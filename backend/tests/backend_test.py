"""NarrativeForge backend API tests."""
import os
import time
import json
import requests
import pytest

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "http://localhost:8000").rstrip("/")
API = f"{BASE_URL}/api"

SAMPLE_TEXT = (
    "The Transformer is a neural network architecture introduced in 2017 by Vaswani et al. "
    "It relies entirely on self-attention mechanisms, dispensing with recurrence and convolutions. "
    "This architecture became the foundation for large language models like GPT and BERT, "
    "enabling parallelization and better handling of long-range dependencies in sequence data."
)


@pytest.fixture(scope="module")
def s():
    session = requests.Session()
    session.headers.update({"Content-Type": "application/json"})
    return session


# --- Basic endpoints ---
def test_root_status(s):
    r = s.get(f"{API}/")
    assert r.status_code == 200
    data = r.json()
    assert data["status"] == "ok"
    assert data["service"] == "narrativeforge"


def test_formats(s):
    r = s.get(f"{API}/formats")
    assert r.status_code == 200
    ids = {f["id"] for f in r.json()["formats"]}
    assert {"twitter_thread", "linkedin_post", "youtube_script"}.issubset(ids)


# --- Validation ---
def test_invalid_format_returns_400(s):
    r = s.post(f"{API}/runs", json={"source_type": "text", "source": SAMPLE_TEXT, "format": "bad_format"})
    assert r.status_code == 400


def test_empty_text_returns_400(s):
    r = s.post(f"{API}/runs", json={"source_type": "text", "source": "   ", "format": "twitter_thread"})
    assert r.status_code == 400


# --- Create run (text) and wait for completion ---
@pytest.fixture(scope="module")
def text_run_id(s):
    r = s.post(f"{API}/runs", json={"source_type": "text", "source": SAMPLE_TEXT, "format": "twitter_thread"})
    assert r.status_code == 200, r.text
    data = r.json()
    assert "run_id" in data
    assert "title" in data
    assert "preview" in data
    return data["run_id"]


def test_sse_stream_emits_agent_events(s, text_run_id):
    """Consume SSE stream and verify agent_start/end for at least extractor/planner/writer/critic and done."""
    url = f"{API}/runs/{text_run_id}/stream"
    seen_agents_start = set()
    seen_agents_end = set()
    got_done = False
    with requests.get(url, stream=True, timeout=180) as resp:
        assert resp.status_code == 200
        current_event = None
        for raw in resp.iter_lines(decode_unicode=True):
            if raw is None:
                continue
            if raw.startswith("event:"):
                current_event = raw.split(":", 1)[1].strip()
            elif raw.startswith("data:"):
                data_str = raw.split(":", 1)[1].strip()
                try:
                    payload = json.loads(data_str) if data_str else {}
                except Exception:
                    payload = {}
                if current_event == "agent_start":
                    seen_agents_start.add(payload.get("agent"))
                elif current_event == "agent_end":
                    seen_agents_end.add(payload.get("agent"))
                elif current_event == "done":
                    got_done = True
                    break
    assert got_done, f"never got done event. starts={seen_agents_start} ends={seen_agents_end}"
    required = {"extractor", "planner", "writer", "critic"}
    assert required.issubset(seen_agents_start), f"missing starts: {required - seen_agents_start}"
    assert required.issubset(seen_agents_end), f"missing ends: {required - seen_agents_end}"


def test_run_detail_after_completion(s, text_run_id):
    # Poll for status=done
    deadline = time.time() + 60
    doc = None
    while time.time() < deadline:
        r = s.get(f"{API}/runs/{text_run_id}")
        assert r.status_code == 200
        doc = r.json()
        if doc.get("status") == "done":
            break
        time.sleep(2)
    assert doc and doc["status"] == "done", f"run not done: {doc.get('status')}"
    assert doc.get("final_output"), "final_output empty"
    scores = doc.get("final_scores") or {}
    for k in ("overall", "faithfulness", "clarity", "voice"):
        assert isinstance(scores.get(k), int), f"score {k} not int: {scores}"
    trace = doc.get("trace") or []
    assert len(trace) >= 4, f"trace too short: {len(trace)}"


def test_list_runs_sorted_desc(s, text_run_id):
    r = s.get(f"{API}/runs")
    assert r.status_code == 200
    runs = r.json()["runs"]
    assert len(runs) >= 1
    ids = [x["id"] for x in runs]
    assert text_run_id in ids
    # sorted desc by created_at
    created = [x["created_at"] for x in runs]
    assert created == sorted(created, reverse=True)


# --- URL source ---
def test_create_run_from_url(s):
    r = s.post(
        f"{API}/runs",
        json={
            "source_type": "url",
            "source": "https://en.wikipedia.org/wiki/Transformer_(deep_learning_architecture)",
            "format": "linkedin_post",
        },
    )
    assert r.status_code == 200, r.text
    data = r.json()
    assert "run_id" in data
    assert data.get("preview")


# --- Delete ---
def test_delete_run(s):
    # create a quick run then delete
    r = s.post(f"{API}/runs", json={"source_type": "text", "source": SAMPLE_TEXT, "format": "youtube_script"})
    assert r.status_code == 200
    rid = r.json()["run_id"]
    d = s.delete(f"{API}/runs/{rid}")
    assert d.status_code == 200
    assert d.json().get("deleted") is True
    g = s.get(f"{API}/runs/{rid}")
    assert g.status_code == 404
