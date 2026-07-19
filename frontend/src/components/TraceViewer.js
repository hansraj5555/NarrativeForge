import { useState } from "react";
import { TRACE } from "@/constants/testIds";
import { ChevronDown } from "lucide-react";

const LABELS = {
  extractor: "Extractor",
  planner: "Planner",
  writer: "Writer",
  critic: "Critic",
  rewriter: "Rewriter",
};

function formatOutput(output) {
  if (output == null) return "—";
  if (typeof output === "string") return output;
  try {
    return JSON.stringify(output, null, 2);
  } catch {
    return String(output);
  }
}

function TraceStep({ step, defaultOpen }) {
  const [open, setOpen] = useState(!!defaultOpen);
  const hasContent = step.output != null || step.prompt;
  const outputText = formatOutput(step.output);
  return (
    <div
      data-testid={TRACE.step(step.agent)}
      className="border border-[rgb(var(--nf-border))] bg-[rgb(var(--nf-panel))]"
    >
      <button
        data-testid={TRACE.stepToggle(step.agent)}
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between px-4 py-3 hover:bg-[rgb(var(--nf-panel-2))] transition-colors text-left"
      >
        <div className="flex items-center gap-3">
          <span className="font-mono text-[11px] uppercase tracking-widest text-[rgb(var(--nf-text-3))]">
            agent
          </span>
          <span className="font-display font-bold text-[14px]">
            {LABELS[step.agent] || step.agent}
          </span>
          <span
            className={`nf-mono-label ${
              step.status === "done"
                ? "text-[#10B981]"
                : step.status === "running"
                ? "text-[#FF4500]"
                : step.status === "error"
                ? "text-[#EF4444]"
                : "text-[rgb(var(--nf-text-3))]"
            }`}
          >
            · {step.status}
            {step.duration_ms ? ` · ${step.duration_ms}ms` : ""}
          </span>
        </div>
        <ChevronDown
          size={14}
          className={`text-[rgb(var(--nf-text-3))] transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>
      {open && hasContent && (
        <div className="border-t border-[rgb(var(--nf-border))] bg-[rgb(var(--nf-terminal))]">
          {step.prompt && (
            <div className="p-4 border-b border-[rgb(var(--nf-border))]">
              <div className="nf-mono-label mb-2">system prompt</div>
              <pre className="whitespace-pre-wrap font-mono text-[11.5px] leading-relaxed text-[rgb(var(--nf-text-2))] max-h-[240px] overflow-auto">
                {step.prompt}
              </pre>
            </div>
          )}
          <div className="p-4">
            <div className="nf-mono-label mb-2">output</div>
            <pre className="whitespace-pre-wrap font-mono text-[12px] leading-relaxed text-white max-h-[420px] overflow-auto">
              {outputText}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}

export default function TraceViewer({ steps }) {
  const visibleAgents = ["extractor", "planner", "writer", "critic", "rewriter"].filter(
    (a) => steps[a] && (steps[a].status !== "pending" || a !== "rewriter")
  );

  return (
    <div className="p-6 lg:p-8" data-testid={TRACE.container}>
      <div className="mb-4 flex items-baseline justify-between">
        <div>
          <div className="nf-mono-label mb-2">05 · trace</div>
          <h2 className="font-display text-2xl font-bold tracking-tight">
            Agent trace
          </h2>
        </div>
        <div className="nf-mono-label">
          every prompt · every output · fully inspectable
        </div>
      </div>

      <div className="grid gap-2">
        {visibleAgents.map((a) => (
          <TraceStep key={a} step={steps[a]} />
        ))}
      </div>
    </div>
  );
}
