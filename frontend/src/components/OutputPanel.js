import { useState } from "react";
import { OUTPUT } from "@/constants/testIds";
import { Copy, CheckCheck, Sparkles } from "lucide-react";
import { toast } from "sonner";

const FMT_LABEL = {
  twitter_thread: "Twitter Thread",
  linkedin_post: "LinkedIn Post",
  youtube_script: "YouTube Script",
};

function ScoreCard({ name, label, value }) {
  const v = value ?? 0;
  const color =
    v >= 4.5 ? "text-[#10B981]" : v >= 3.5 ? "text-[#FF4500]" : v >= 2 ? "text-[#F59E0B]" : "text-[#EF4444]";
  return (
    <div
      data-testid={OUTPUT.scoreCard(name)}
      className="bg-[rgb(var(--nf-panel))] p-5 flex flex-col justify-between min-h-[110px]"
    >
      <div className="nf-mono-label">{label}</div>
      <div className={`font-display font-black text-4xl leading-none ${color}`}>
        {v > 0 ? v.toFixed(1) : "—"}
        <span className="text-[rgb(var(--nf-text-3))] text-lg font-medium ml-1">
          /5
        </span>
      </div>
    </div>
  );
}

export default function OutputPanel({
  format,
  finalOutput,
  finalScores,
  rewrote,
  isStreaming,
}) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    if (!finalOutput) return;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(finalOutput);
      } else {
        const ta = document.createElement("textarea");
        ta.value = finalOutput;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      }
      setCopied(true);
      toast.success("Copied to clipboard");
      setTimeout(() => setCopied(false), 1600);
    } catch (err) {
      console.warn("clipboard copy failed", err);
      toast.error("Copy blocked by browser — select the text manually");
    }
  };

  const scores = finalScores || {};

  return (
    <div className="p-6 lg:p-8" data-testid={OUTPUT.panel}>
      <div className="flex items-baseline justify-between mb-6 flex-wrap gap-2">
        <div>
          <div className="nf-mono-label mb-2">04 · final output</div>
          <h2 className="font-display text-2xl font-bold tracking-tight">
            {format ? FMT_LABEL[format] : "Result"}
          </h2>
        </div>
        <div className="flex items-center gap-3">
          {rewrote && (
            <span
              data-testid={OUTPUT.rewroteBadge}
              className="nf-mono-label border border-[#FF4500] text-[#FF4500] px-2.5 py-1.5"
            >
              rewrote v1 → v2
            </span>
          )}
          {finalOutput && (
            <button
              data-testid={OUTPUT.copyButton}
              onClick={copy}
              className="inline-flex items-center gap-2 font-mono uppercase tracking-widest text-[11px] border border-[rgb(var(--nf-border))] hover:border-[#FF4500] hover:text-[#FF4500] px-3 py-2 transition-colors"
            >
              {copied ? <CheckCheck size={12} /> : <Copy size={12} />}
              {copied ? "copied" : "copy"}
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_360px] gap-px bg-[rgb(var(--nf-border))]">
        {/* Output text */}
        <div className="bg-[rgb(var(--nf-terminal))] p-6 min-h-[280px]">
          {finalOutput ? (
            <pre
              data-testid={OUTPUT.finalText}
              className="whitespace-pre-wrap font-mono text-[13.5px] leading-relaxed text-white"
            >
              {finalOutput}
            </pre>
          ) : (
            <div
              data-testid={OUTPUT.emptyState}
              className="h-full flex flex-col items-center justify-center text-center"
            >
              <Sparkles
                size={22}
                className={`mb-3 ${
                  isStreaming ? "text-[#FF4500] animate-pulse" : "text-[rgb(var(--nf-text-3))]"
                }`}
              />
              <div className="font-mono text-[13px] text-[rgb(var(--nf-text-2))]">
                {isStreaming
                  ? "Writing your piece..."
                  : "Run the pipeline to see the final output here"}
              </div>
            </div>
          )}
        </div>

        {/* Scorecards */}
        <div className="grid grid-cols-2 xl:grid-cols-1 gap-px bg-[rgb(var(--nf-border))]">
          <ScoreCard name="overall" label="overall" value={scores.overall} />
          <ScoreCard
            name="faithfulness"
            label="faithfulness"
            value={scores.faithfulness}
          />
          <ScoreCard name="clarity" label="clarity" value={scores.clarity} />
          <ScoreCard name="voice" label="voice" value={scores.voice} />
        </div>
      </div>

      {scores.issues && scores.issues.length > 0 && (
        <div className="mt-6 nf-panel nf-border p-5">
          <div className="nf-mono-label mb-3">critic · residual issues</div>
          <ul className="space-y-1.5 font-mono text-[12.5px] text-[rgb(var(--nf-text-2))]">
            {scores.issues.map((iss, i) => (
              <li key={i} className="flex gap-2">
                <span className="text-[#FF4500]">›</span>
                <span>{iss}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
