"""NarrativeForge FastAPI backend.

Endpoints:
  POST /api/runs           -> create a run (text or URL source), returns run_id
  POST /api/runs/upload    -> create a run from PDF upload
  GET  /api/runs/{id}/stream -> SSE stream of agent trace events for a run
  GET  /api/runs           -> list recent runs (for history sidebar)
  GET  /api/runs/{id}      -> full run detail (trace + output + scores)
  DELETE /api/runs/{id}    -> delete a run
"""
import asyncio
import json
import logging
import os
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, APIRouter, HTTPException, UploadFile, File, Form
from fastapi.responses import StreamingResponse
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

from models import Run, AgentTraceStep, EvalScores, now_iso
from source_loader import load_from_text, load_from_url, load_from_pdf
from agents import run_pipeline, TraceEvent, FORMAT_LABELS  # noqa: E402

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s - %(message)s")
logger = logging.getLogger("narrativeforge")

# MongoDB
mongo_url = os.environ["MONGO_URL"]
mongo_client = AsyncIOMotorClient(mongo_url)
db = mongo_client[os.environ["DB_NAME"]]
runs_col = db["nf_runs"]

# In-memory queue per run for SSE (single-worker uvicorn assumption)
_run_state: dict[str, dict] = {}
_run_queues: dict[str, asyncio.Queue] = {}

app = FastAPI(title="NarrativeForge")
api = APIRouter(prefix="/api")


VALID_FORMATS = set(FORMAT_LABELS.keys())


class CreateRunRequest(BaseModel):
    source_type: str  # text | url
    source: str
    format: str


@api.get("/")
async def root():
    return {"service": "narrativeforge", "status": "ok"}


@api.get("/formats")
async def list_formats():
    return {"formats": [{"id": k, "label": v} for k, v in FORMAT_LABELS.items()]}


async def _persist_run(run: Run):
    doc = run.model_dump()
    await runs_col.replace_one({"id": run.id}, doc, upsert=True)


async def _load_source(source_type: str, source: str) -> tuple[str, str, str]:
    """Returns (title, cleaned_text, ref)."""
    if source_type == "text":
        title, text = load_from_text(source)
        return title, text, "Pasted text"
    if source_type == "url":
        try:
            title, text = await load_from_url(source)
        except HTTPException:
            raise
        except Exception as e:
            raise HTTPException(400, f"Could not fetch URL: {e}")
        return title, text, source
    raise HTTPException(400, f"Unsupported source_type: {source_type}")


async def _bootstrap_run_from_text(source_type: str, source_ref: str, title: str, text: str, fmt: str) -> Run:
    if fmt not in VALID_FORMATS:
        raise HTTPException(400, f"Invalid format. Choose from {sorted(VALID_FORMATS)}")
    if not text.strip():
        raise HTTPException(400, "Source is empty")
    run = Run(
        source_type=source_type,
        source_ref=source_ref,
        source_title=title,
        source_preview=text.strip()[:220],
        format=fmt,
    )
    await _persist_run(run)
    _run_state[run.id] = {
        "run_id": run.id,
        "source_text": text,
        "format": fmt,
        "trace_steps": [],
    }
    _run_queues[run.id] = asyncio.Queue()
    # kick off the pipeline in the background
    asyncio.create_task(_execute_run(run.id))
    return run


async def _execute_run(run_id: str):
    """Run the agent pipeline, push trace events to the run's SSE queue, persist final run."""
    state = _run_state[run_id]
    q = _run_queues[run_id]
    trace_steps: list[AgentTraceStep] = []
    current_step: Optional[AgentTraceStep] = None
    try:
        async for ev in run_pipeline(state):
            # persist step
            if ev.type == "agent_start":
                current_step = AgentTraceStep(
                    agent=ev.agent,
                    status="running",
                    started_at=ev.payload.get("started_at"),
                )
                trace_steps.append(current_step)
            elif ev.type == "agent_end":
                if trace_steps and trace_steps[-1].agent == ev.agent:
                    trace_steps[-1].status = "done"
                    trace_steps[-1].finished_at = ev.payload.get("finished_at")
                    trace_steps[-1].duration_ms = ev.payload.get("duration_ms")
                    trace_steps[-1].prompt = ev.payload.get("prompt")
                    trace_steps[-1].output = ev.payload.get("output")
            elif ev.type == "agent_error":
                if trace_steps and trace_steps[-1].agent == ev.agent:
                    trace_steps[-1].status = "error"
                    trace_steps[-1].error = ev.payload.get("error")

            await q.put(
                {
                    "type": ev.type,
                    "agent": ev.agent,
                    "payload": ev.payload,
                }
            )

        # completed successfully -> update the persisted Run doc
        final_output = state.get("final_output")
        final_scores_dict = state.get("final_scores") or state.get("critique") or {}
        await runs_col.update_one(
            {"id": run_id},
            {
                "$set": {
                    "status": "done",
                    "extracted": state.get("extracted"),
                    "plan": state.get("plan"),
                    "draft_v1": state.get("draft_v1"),
                    "critique": state.get("critique"),
                    "final_output": final_output,
                    "final_scores": final_scores_dict,
                    "trace": [s.model_dump() for s in trace_steps],
                }
            },
        )
        await q.put({"type": "done"})
    except Exception as e:
        logger.exception("pipeline failure for run %s", run_id)
        await runs_col.update_one(
            {"id": run_id},
            {
                "$set": {
                    "status": "error",
                    "error": str(e),
                    "trace": [s.model_dump() for s in trace_steps],
                }
            },
        )
        await q.put({"type": "pipeline_error", "error": str(e)})
        await q.put({"type": "done"})
    finally:
        # keep state briefly in memory then release
        await asyncio.sleep(2)
        _run_state.pop(run_id, None)


@api.post("/runs")
async def create_run(req: CreateRunRequest):
    title, text, ref = await _load_source(req.source_type, req.source)
    run = await _bootstrap_run_from_text(req.source_type, ref, title, text, req.format)
    return {"run_id": run.id, "title": title, "preview": run.source_preview}


@api.post("/runs/upload")
async def create_run_upload(
    format: str = Form(...),
    file: UploadFile = File(...),
):
    if not file.filename.lower().endswith(".pdf"):
        raise HTTPException(400, "Only PDF uploads are supported")
    data = await file.read()
    if len(data) > 15 * 1024 * 1024:
        raise HTTPException(400, "PDF too large (max 15MB)")
    title, text = load_from_pdf(data)
    run = await _bootstrap_run_from_text("pdf", file.filename, title, text, format)
    return {"run_id": run.id, "title": title, "preview": run.source_preview}


@api.get("/runs/{run_id}/stream")
async def stream_run(run_id: str):
    q = _run_queues.get(run_id)
    if q is None:
        # maybe run already completed — fetch state and emit a final event
        doc = await runs_col.find_one({"id": run_id}, {"_id": 0})
        if not doc:
            raise HTTPException(404, "run not found")

        async def replay():
            yield f"event: snapshot\ndata: {json.dumps(doc)}\n\n"
            yield "event: done\ndata: {}\n\n"

        return StreamingResponse(
            replay(),
            media_type="text/event-stream",
            headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
        )

    async def event_stream():
        while True:
            try:
                event = await asyncio.wait_for(q.get(), timeout=180.0)
            except asyncio.TimeoutError:
                yield "event: ping\ndata: {}\n\n"
                continue
            data = json.dumps(event)
            evt_name = event.get("type", "message")
            yield f"event: {evt_name}\ndata: {data}\n\n"
            if event.get("type") == "done":
                break
        # cleanup
        _run_queues.pop(run_id, None)

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@api.get("/runs")
async def list_runs(limit: int = 30):
    cursor = runs_col.find(
        {},
        {
            "_id": 0,
            "id": 1,
            "created_at": 1,
            "source_title": 1,
            "source_preview": 1,
            "source_type": 1,
            "format": 1,
            "status": 1,
            "final_scores": 1,
        },
    ).sort("created_at", -1).limit(limit)
    return {"runs": await cursor.to_list(length=limit)}


@api.get("/runs/{run_id}")
async def get_run(run_id: str):
    doc = await runs_col.find_one({"id": run_id}, {"_id": 0})
    if not doc:
        raise HTTPException(404, "run not found")
    return doc


@api.delete("/runs/{run_id}")
async def delete_run(run_id: str):
    result = await runs_col.delete_one({"id": run_id})
    if result.deleted_count == 0:
        raise HTTPException(404, "run not found")
    return {"deleted": True}


app.include_router(api)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get("CORS_ORIGINS", "*").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("shutdown")
async def shutdown():
    mongo_client.close()
