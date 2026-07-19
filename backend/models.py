"""Pydantic models for NarrativeForge."""
from datetime import datetime, timezone
from typing import Any, Optional
import uuid
from pydantic import BaseModel, Field, ConfigDict


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class AgentTraceStep(BaseModel):
    model_config = ConfigDict(extra="ignore")
    agent: str  # extractor | planner | writer | critic | rewriter
    status: str  # pending | running | done | error
    started_at: Optional[str] = None
    finished_at: Optional[str] = None
    prompt: Optional[str] = None
    output: Any = None
    error: Optional[str] = None
    duration_ms: Optional[int] = None


class EvalScores(BaseModel):
    model_config = ConfigDict(extra="ignore")
    faithfulness: int = 0
    clarity: int = 0
    voice: int = 0
    overall: int = 0
    issues: list[str] = Field(default_factory=list)
    rewrite_instructions: str = ""


class Run(BaseModel):
    """A single pipeline run."""
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    created_at: str = Field(default_factory=now_iso)
    source_type: str  # text | url | pdf
    source_ref: str  # url string or short label
    source_title: str
    source_preview: str  # first ~200 chars for the sidebar
    format: str  # twitter_thread | linkedin_post | youtube_script
    status: str = "running"  # running | done | error
    extracted: Optional[dict] = None
    plan: Optional[dict] = None
    draft_v1: Optional[str] = None
    critique: Optional[EvalScores] = None
    final_output: Optional[str] = None
    final_scores: Optional[EvalScores] = None
    trace: list[AgentTraceStep] = Field(default_factory=list)
    error: Optional[str] = None


class GenerateRequest(BaseModel):
    source_type: str  # text | url
    source: str
    format: str  # twitter_thread | linkedin_post | youtube_script
