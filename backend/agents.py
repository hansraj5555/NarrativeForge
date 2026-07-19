"""Multi-agent pipeline for NarrativeForge.

A 4-node state graph (LangGraph-style):
  extractor -> planner -> writer -> critic -> (conditional) rewriter -> END

State is a dict passed between nodes. Each node yields TraceEvent objects
so we can stream progress over SSE.
"""
from __future__ import annotations
import json
import os
import time
from datetime import datetime, timezone
from typing import AsyncIterator
from dataclasses import dataclass, field

from google import genai
from google.genai import types

from prompts import (
    EXTRACTOR_PROMPT,
    PLANNER_PROMPT_TEMPLATE,
    WRITER_PROMPT_TEMPLATE,
    CRITIC_PROMPT,
    REWRITER_PROMPT_TEMPLATE,
    FORMAT_CONSTRAINTS,
    FORMAT_LABELS,
)


MODEL_NAME = os.environ.get("GEMINI_MODEL", "gemini-2.5-flash")


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


@dataclass
class TraceEvent:
    """Streaming event emitted by a node."""
    type: str  # agent_start | agent_end | agent_error | pipeline_done | pipeline_error
    agent: str
    payload: dict = field(default_factory=dict)


def _strip_code_fences(text: str) -> str:
    t = text.strip()
    if t.startswith("```"):
        # remove first fence line and last fence line
        lines = t.split("\n")
        if lines[0].startswith("```"):
            lines = lines[1:]
        if lines and lines[-1].strip().startswith("```"):
            lines = lines[:-1]
        t = "\n".join(lines)
    return t.strip()


def _parse_json(text: str) -> dict:
    stripped = _strip_code_fences(text)
    # find first { and last }
    try:
        return json.loads(stripped)
    except json.JSONDecodeError:
        start = stripped.find("{")
        end = stripped.rfind("}")
        if start != -1 and end != -1 and end > start:
            return json.loads(stripped[start : end + 1])
        raise


async def _call_llm(session_id: str, system_message: str, user_text: str) -> str:
    prompt = f"Run: {session_id}\n\n{user_text}"
    client = genai.Client(api_key=os.environ["GEMINI_API_KEY"])
    response = await client.aio.models.generate_content(
        model=MODEL_NAME,
        contents=prompt,
        config=types.GenerateContentConfig(system_instruction=system_message),
    )
    if not response.text:
        raise RuntimeError("Gemini returned an empty response")
    return response.text


# ============================================================
# Nodes
# ============================================================

async def node_extractor(state: dict) -> AsyncIterator[TraceEvent]:
    agent = "extractor"
    yield TraceEvent("agent_start", agent, {"started_at": _now()})
    t0 = time.time()
    try:
        source = state["source_text"]
        user = f"SOURCE MATERIAL:\n\n{source}\n\nReturn the JSON now."
        raw = await _call_llm(state["run_id"] + ":ext", EXTRACTOR_PROMPT, user)
        parsed = _parse_json(raw)
        state["extracted"] = parsed
        yield TraceEvent(
            "agent_end",
            agent,
            {
                "output": parsed,
                "prompt": EXTRACTOR_PROMPT,
                "duration_ms": int((time.time() - t0) * 1000),
                "finished_at": _now(),
            },
        )
    except Exception as e:
        yield TraceEvent("agent_error", agent, {"error": str(e)})
        raise


async def node_planner(state: dict) -> AsyncIterator[TraceEvent]:
    agent = "planner"
    yield TraceEvent("agent_start", agent, {"started_at": _now()})
    t0 = time.time()
    try:
        fmt = state["format"]
        sys_prompt = PLANNER_PROMPT_TEMPLATE.format(
            format_name=FORMAT_LABELS[fmt],
            format_constraints=FORMAT_CONSTRAINTS[fmt],
        )
        user = f"EXTRACTED FACTS:\n{json.dumps(state['extracted'], indent=2)}\n\nReturn the JSON outline now."
        raw = await _call_llm(state["run_id"] + ":plan", sys_prompt, user)
        parsed = _parse_json(raw)
        state["plan"] = parsed
        yield TraceEvent(
            "agent_end",
            agent,
            {
                "output": parsed,
                "prompt": sys_prompt,
                "duration_ms": int((time.time() - t0) * 1000),
                "finished_at": _now(),
            },
        )
    except Exception as e:
        yield TraceEvent("agent_error", agent, {"error": str(e)})
        raise


async def node_writer(state: dict) -> AsyncIterator[TraceEvent]:
    agent = "writer"
    yield TraceEvent("agent_start", agent, {"started_at": _now()})
    t0 = time.time()
    try:
        fmt = state["format"]
        plan = state["plan"]
        sys_prompt = WRITER_PROMPT_TEMPLATE.format(
            format_name=FORMAT_LABELS[fmt],
            voice=plan.get("voice", "clear, punchy"),
            target_length=plan.get("target_length", ""),
            format_constraints=FORMAT_CONSTRAINTS[fmt],
        )
        user = (
            f"OUTLINE:\n{json.dumps(plan, indent=2)}\n\n"
            f"EXTRACTED FACTS (ground truth):\n{json.dumps(state['extracted'], indent=2)}\n\n"
            f"Write the {FORMAT_LABELS[fmt]} now."
        )
        draft = await _call_llm(state["run_id"] + ":write", sys_prompt, user)
        draft = _strip_code_fences(draft)
        state["draft_v1"] = draft
        yield TraceEvent(
            "agent_end",
            agent,
            {
                "output": draft,
                "prompt": sys_prompt,
                "duration_ms": int((time.time() - t0) * 1000),
                "finished_at": _now(),
            },
        )
    except Exception as e:
        yield TraceEvent("agent_error", agent, {"error": str(e)})
        raise


async def node_critic(state: dict) -> AsyncIterator[TraceEvent]:
    agent = "critic"
    yield TraceEvent("agent_start", agent, {"started_at": _now()})
    t0 = time.time()
    try:
        draft = state.get("draft_v2") or state["draft_v1"]
        user = (
            f"SOURCE FACTS:\n{json.dumps(state['extracted'], indent=2)}\n\n"
            f"DRAFT ({FORMAT_LABELS[state['format']]}):\n{draft}\n\n"
            "Score now."
        )
        raw = await _call_llm(state["run_id"] + ":crit", CRITIC_PROMPT, user)
        parsed = _parse_json(raw)
        # if second pass, store final; else store initial critique
        if state.get("draft_v2"):
            state["final_scores"] = parsed
        else:
            state["critique"] = parsed
        yield TraceEvent(
            "agent_end",
            agent,
            {
                "output": parsed,
                "prompt": CRITIC_PROMPT,
                "duration_ms": int((time.time() - t0) * 1000),
                "finished_at": _now(),
            },
        )
    except Exception as e:
        yield TraceEvent("agent_error", agent, {"error": str(e)})
        raise


async def node_rewriter(state: dict) -> AsyncIterator[TraceEvent]:
    agent = "rewriter"
    yield TraceEvent("agent_start", agent, {"started_at": _now()})
    t0 = time.time()
    try:
        fmt = state["format"]
        critique = state["critique"]
        sys_prompt = REWRITER_PROMPT_TEMPLATE.format(
            format_name=FORMAT_LABELS[fmt],
            rewrite_instructions=critique.get("rewrite_instructions", ""),
            format_constraints=FORMAT_CONSTRAINTS[fmt],
        )
        user = (
            f"ORIGINAL DRAFT:\n{state['draft_v1']}\n\n"
            f"ISSUES TO FIX:\n{json.dumps(critique.get('issues', []), indent=2)}\n\n"
            f"EXTRACTED FACTS (ground truth):\n{json.dumps(state['extracted'], indent=2)}\n\n"
            "Write the improved version now."
        )
        v2 = await _call_llm(state["run_id"] + ":rw", sys_prompt, user)
        v2 = _strip_code_fences(v2)
        state["draft_v2"] = v2
        yield TraceEvent(
            "agent_end",
            agent,
            {
                "output": v2,
                "prompt": sys_prompt,
                "duration_ms": int((time.time() - t0) * 1000),
                "finished_at": _now(),
            },
        )
    except Exception as e:
        yield TraceEvent("agent_error", agent, {"error": str(e)})
        raise


# ============================================================
# Orchestrator
# ============================================================

# Threshold: if any dimension < this, we rewrite once
REWRITE_THRESHOLD = 4


async def run_pipeline(state: dict) -> AsyncIterator[TraceEvent]:
    """Sequentially run the 4-node state graph, streaming trace events."""
    try:
        async for ev in node_extractor(state):
            yield ev
        async for ev in node_planner(state):
            yield ev
        async for ev in node_writer(state):
            yield ev
        async for ev in node_critic(state):
            yield ev

        c = state["critique"]
        needs_rewrite = min(
            c.get("faithfulness", 5),
            c.get("clarity", 5),
            c.get("voice", 5),
        ) < REWRITE_THRESHOLD

        if needs_rewrite:
            async for ev in node_rewriter(state):
                yield ev
            async for ev in node_critic(state):
                yield ev
            state["final_output"] = state["draft_v2"]
        else:
            state["final_output"] = state["draft_v1"]
            state["final_scores"] = state["critique"]

        yield TraceEvent(
            "pipeline_done",
            "orchestrator",
            {
                "final_output": state["final_output"],
                "final_scores": state["final_scores"],
                "rewrote": needs_rewrite,
            },
        )
    except Exception as e:
        yield TraceEvent("pipeline_error", "orchestrator", {"error": str(e)})
