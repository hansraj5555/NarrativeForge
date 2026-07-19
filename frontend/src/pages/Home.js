import { useEffect, useState, useCallback, useRef } from "react";
import { toast } from "sonner";
import {
  createTextRun,
  uploadPdfRun,
  listRuns,
  getRun,
  deleteRun,
  openRunStream,
} from "@/lib/api";
import InputPanel from "@/components/InputPanel";
import AgentTimeline from "@/components/AgentTimeline";
import OutputPanel from "@/components/OutputPanel";
import HistorySidebar from "@/components/HistorySidebar";
import TraceViewer from "@/components/TraceViewer";
import AppHeader from "@/components/AppHeader";

const AGENT_ORDER = ["extractor", "planner", "writer", "critic", "rewriter"];

function emptyStepMap() {
  const m = {};
  AGENT_ORDER.forEach((a) => {
    m[a] = { agent: a, status: "pending", output: null, prompt: null };
  });
  // rewriter is only active conditionally, keep as hidden until it fires
  m.rewriter.hidden = true;
  return m;
}

export default function Home() {
  const [runs, setRuns] = useState([]);
  const [selectedRunId, setSelectedRunId] = useState(null);
  const [steps, setSteps] = useState(emptyStepMap());
  const [finalOutput, setFinalOutput] = useState(null);
  const [finalScores, setFinalScores] = useState(null);
  const [runMeta, setRunMeta] = useState(null); // title, format, status
  const [isStreaming, setIsStreaming] = useState(false);
  const [rewrote, setRewrote] = useState(false);
  const closeStreamRef = useRef(null);

  const refreshRuns = useCallback(async () => {
    try {
      const list = await listRuns();
      setRuns(list);
    } catch (e) {
      console.error(e);
    }
  }, []);

  useEffect(() => {
    refreshRuns();
  }, [refreshRuns]);

  useEffect(() => {
    return () => {
      if (closeStreamRef.current) closeStreamRef.current();
    };
  }, []);

  const resetView = () => {
    setSteps(emptyStepMap());
    setFinalOutput(null);
    setFinalScores(null);
    setRewrote(false);
    setRunMeta(null);
    setSelectedRunId(null);
  };

  const startStream = (runId, meta) => {
    setSelectedRunId(runId);
    setRunMeta(meta);
    setIsStreaming(true);
    setFinalOutput(null);
    setFinalScores(null);
    setRewrote(false);
    setSteps(emptyStepMap());

    if (closeStreamRef.current) closeStreamRef.current();

    closeStreamRef.current = openRunStream(runId, {
      onAgentStart: (evt) => {
        setSteps((prev) => ({
          ...prev,
          [evt.agent]: {
            ...prev[evt.agent],
            status: "running",
            hidden: false,
            started_at: evt.payload?.started_at,
          },
        }));
      },
      onAgentEnd: (evt) => {
        setSteps((prev) => ({
          ...prev,
          [evt.agent]: {
            ...prev[evt.agent],
            status: "done",
            hidden: false,
            output: evt.payload?.output,
            prompt: evt.payload?.prompt,
            duration_ms: evt.payload?.duration_ms,
            finished_at: evt.payload?.finished_at,
          },
        }));
      },
      onAgentError: (evt) => {
        setSteps((prev) => ({
          ...prev,
          [evt.agent]: {
            ...prev[evt.agent],
            status: "error",
            error: evt.payload?.error,
          },
        }));
        toast.error(`${evt.agent} failed: ${evt.payload?.error || "unknown"}`);
      },
      onPipelineDone: (evt) => {
        setFinalOutput(evt.payload?.final_output);
        setFinalScores(evt.payload?.final_scores);
        setRewrote(!!evt.payload?.rewrote);
      },
      onPipelineError: (evt) => {
        toast.error(`Pipeline error: ${evt.error || "unknown"}`);
      },
      onDone: () => {
        setIsStreaming(false);
        refreshRuns();
      },
      onError: () => {
        setIsStreaming(false);
      },
    });
  };

  const handleGenerate = async ({ sourceType, source, file, format }) => {
    try {
      let created;
      if (sourceType === "pdf") {
        if (!file) {
          toast.error("Please choose a PDF file");
          return;
        }
        created = await uploadPdfRun({ file, format });
      } else {
        if (!source || !source.trim()) {
          toast.error("Please paste text or a URL");
          return;
        }
        created = await createTextRun({ sourceType, source, format });
      }
      toast.success(`Run started · ${created.title?.slice(0, 60) || ""}`);
      startStream(created.run_id, {
        title: created.title,
        preview: created.preview,
        format,
        status: "running",
      });
      refreshRuns();
    } catch (e) {
      const msg = e?.response?.data?.detail || e.message || "Failed to start run";
      toast.error(msg);
    }
  };

  const handleSelectRun = async (runId) => {
    try {
      const run = await getRun(runId);
      setSelectedRunId(runId);
      setRunMeta({
        title: run.source_title,
        preview: run.source_preview,
        format: run.format,
        status: run.status,
      });
      const stepMap = emptyStepMap();
      (run.trace || []).forEach((s) => {
        stepMap[s.agent] = {
          agent: s.agent,
          status: s.status,
          hidden: false,
          output: s.output,
          prompt: s.prompt,
          duration_ms: s.duration_ms,
          error: s.error,
        };
      });
      setSteps(stepMap);
      setFinalOutput(run.final_output);
      setFinalScores(run.final_scores);
      setRewrote(!!(run.trace || []).find((s) => s.agent === "rewriter"));
      setIsStreaming(run.status === "running");
    } catch (e) {
      toast.error("Could not load run");
    }
  };

  const handleDeleteRun = async (runId) => {
    try {
      await deleteRun(runId);
      if (selectedRunId === runId) resetView();
      refreshRuns();
      toast.success("Run deleted");
    } catch {
      toast.error("Delete failed");
    }
  };

  return (
    <div className="relative z-10 min-h-screen text-white">
      <AppHeader />

      <div className="grid grid-cols-1 lg:grid-cols-[280px_minmax(0,1fr)] gap-px bg-[rgb(var(--nf-border))]">
        <HistorySidebar
          runs={runs}
          selectedRunId={selectedRunId}
          onSelect={handleSelectRun}
          onNew={resetView}
          onDelete={handleDeleteRun}
        />

        <main className="bg-[rgb(var(--nf-bg))] min-h-[calc(100vh-56px)]">
          <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-px bg-[rgb(var(--nf-border))]">
            <section className="bg-[rgb(var(--nf-bg))] p-6 lg:p-8">
              <InputPanel
                onGenerate={handleGenerate}
                isStreaming={isStreaming}
                runMeta={runMeta}
              />
            </section>

            <section className="bg-[rgb(var(--nf-bg))] p-6 lg:p-8">
              <AgentTimeline steps={steps} isStreaming={isStreaming} />
            </section>
          </div>

          <div className="border-t border-[rgb(var(--nf-border))]">
            <OutputPanel
              format={runMeta?.format}
              finalOutput={finalOutput}
              finalScores={finalScores}
              rewrote={rewrote}
              isStreaming={isStreaming}
            />
          </div>

          <div className="border-t border-[rgb(var(--nf-border))]">
            <TraceViewer steps={steps} />
          </div>
        </main>
      </div>
    </div>
  );
}
