import { PIPELINE } from "@/constants/testIds";
import { Check, Circle, X, Loader2 } from "lucide-react";

const AGENTS = [
  { id: "extractor", label: "Extractor", note: "structure the source" },
  { id: "planner", label: "Planner", note: "outline the format" },
  { id: "writer", label: "Writer", note: "draft the piece" },
  { id: "critic", label: "Critic", note: "score & judge" },
  { id: "rewriter", label: "Rewriter", note: "apply feedback (if needed)" },
];

function StatusIcon({ status }) {
  if (status === "done")
    return <Check size={13} strokeWidth={3} className="text-[#10B981]" />;
  if (status === "running")
    return <Loader2 size={13} className="animate-spin text-[#FF4500]" />;
  if (status === "error")
    return <X size={13} strokeWidth={3} className="text-[#EF4444]" />;
  return <Circle size={13} className="text-[rgb(var(--nf-text-3))]" />;
}

function statusColor(status) {
  if (status === "done") return "text-[#10B981]";
  if (status === "running") return "text-[#FF4500]";
  if (status === "error") return "text-[#EF4444]";
  return "text-[rgb(var(--nf-text-3))]";
}

export default function AgentTimeline({ steps, isStreaming }) {
  const anyStarted = Object.values(steps).some((s) => s.status !== "pending");
  return (
    <div data-testid={PIPELINE.timeline} className="nf-fade-in">
      <div className="flex items-center justify-between mb-6">
        <div>
          <div className="nf-mono-label mb-2">03 · pipeline</div>
          <h2 className="font-display text-2xl font-bold tracking-tight">
            Agent timeline
          </h2>
        </div>
        <div
          data-testid={PIPELINE.liveIndicator}
          className={`nf-mono-label flex items-center gap-2 ${
            isStreaming ? "text-[#FF4500]" : "text-[rgb(var(--nf-text-3))]"
          }`}
        >
          <span
            className={`inline-block w-1.5 h-1.5 rounded-full ${
              isStreaming
                ? "bg-[#FF4500] nf-pulse"
                : "bg-[rgb(var(--nf-text-3))]"
            }`}
          />
          {isStreaming ? "streaming" : anyStarted ? "idle" : "waiting"}
        </div>
      </div>

      <ul className="relative">
        {/* vertical rail */}
        <div className="absolute left-[15px] top-2 bottom-2 w-px bg-[rgb(var(--nf-border))]" />

        {AGENTS.filter((a) => !(a.id === "rewriter" && steps.rewriter?.hidden !== false && steps.rewriter?.status === "pending")).map(
          (a) => {
            const s = steps[a.id] || { status: "pending" };
            const hideRewriter = a.id === "rewriter" && s.hidden !== false;
            if (hideRewriter) return null;
            return (
              <li
                key={a.id}
                data-testid={PIPELINE.node(a.id)}
                className="relative pl-10 pb-6 last:pb-0"
              >
                <div className="absolute left-0 top-1 w-8 h-8 flex items-center justify-center border border-[rgb(var(--nf-border))] bg-[rgb(var(--nf-bg))]">
                  <StatusIcon status={s.status} />
                </div>
                <div className="flex items-baseline justify-between">
                  <div>
                    <div className="font-display font-bold text-[15px] tracking-tight">
                      {a.label}
                    </div>
                    <div className="nf-mono-label mt-0.5">{a.note}</div>
                  </div>
                  <div
                    data-testid={PIPELINE.nodeStatus(a.id)}
                    className={`font-mono text-[11px] uppercase tracking-widest ${statusColor(
                      s.status
                    )}`}
                  >
                    {s.status === "running" ? (
                      <span className="nf-cursor">running</span>
                    ) : (
                      s.status
                    )}
                    {s.duration_ms ? (
                      <span className="ml-2 text-[rgb(var(--nf-text-3))]">
                        {s.duration_ms}ms
                      </span>
                    ) : null}
                  </div>
                </div>
                {s.error && (
                  <div className="mt-2 nf-panel-2 nf-border p-2 font-mono text-[11px] text-[#EF4444]">
                    {s.error}
                  </div>
                )}
              </li>
            );
          }
        )}
      </ul>

      <div className="mt-8 nf-panel nf-border p-4">
        <div className="nf-mono-label mb-2">how this works</div>
        <p className="font-mono text-[12px] text-[rgb(var(--nf-text-2))] leading-relaxed">
          A LangGraph-style 4-node graph: <span className="text-white">extract →
          plan → write → judge</span>. If any dimension of the critic score falls
          below 4/5, a{" "}
          <span className="text-[#FF4500]">rewriter</span> node runs once with the
          critic&apos;s rewrite instructions.
        </p>
      </div>
    </div>
  );
}
