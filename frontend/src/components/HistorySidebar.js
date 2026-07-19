import { SIDEBAR } from "@/constants/testIds";
import { Plus, Trash2, FileText, Link as LinkIcon, Upload } from "lucide-react";

const FMT_LABEL = {
  twitter_thread: "twitter",
  linkedin_post: "linkedin",
  youtube_script: "youtube",
};

const SOURCE_ICON = { text: FileText, url: LinkIcon, pdf: Upload };

function relativeTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  const s = Math.floor((Date.now() - d.getTime()) / 1000);
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export default function HistorySidebar({ runs, selectedRunId, onSelect, onNew, onDelete }) {
  return (
    <aside
      data-testid={SIDEBAR.container}
      className="bg-[rgb(var(--nf-panel))] min-h-[calc(100vh-56px)] flex flex-col"
    >
      <div className="p-4 border-b border-[rgb(var(--nf-border))] flex items-center justify-between">
        <div className="nf-mono-label">history</div>
        <button
          data-testid={SIDEBAR.newRunButton}
          onClick={onNew}
          className="inline-flex items-center gap-1.5 font-mono uppercase text-[10px] tracking-widest text-white bg-[#FF4500] hover:bg-[#E03C00] px-2.5 py-1.5 transition-colors"
        >
          <Plus size={11} strokeWidth={3} className="text-black" />
          <span className="text-black">new run</span>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto">
        {runs.length === 0 && (
          <div
            data-testid={SIDEBAR.emptyState}
            className="p-6 text-center nf-mono-label"
          >
            no runs yet.<br />start above ↑
          </div>
        )}
        <ul className="divide-y divide-[rgb(var(--nf-border))]">
          {runs.map((r) => {
            const active = r.id === selectedRunId;
            const Icon = SOURCE_ICON[r.source_type] || FileText;
            const overall = r.final_scores?.overall;
            return (
              <li
                key={r.id}
                data-testid={SIDEBAR.runItem(r.id)}
                onClick={() => onSelect(r.id)}
                className={`group p-4 cursor-pointer transition-colors ${
                  active
                    ? "bg-[rgb(var(--nf-panel-2))] border-l-2 border-[#FF4500]"
                    : "hover:bg-[rgb(var(--nf-panel-2))] border-l-2 border-transparent"
                }`}
              >
                <div className="flex items-start gap-2">
                  <Icon
                    size={12}
                    className="mt-1 text-[rgb(var(--nf-text-3))] shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="font-mono text-[12.5px] text-white truncate">
                      {r.source_title || "Untitled"}
                    </div>
                    <div className="flex items-center gap-2 mt-1.5 nf-mono-label">
                      <span>{FMT_LABEL[r.format]}</span>
                      <span>·</span>
                      <span>{relativeTime(r.created_at)}</span>
                      {overall ? (
                        <>
                          <span>·</span>
                          <span
                            className={
                              overall >= 4
                                ? "text-[#10B981]"
                                : overall >= 3
                                ? "text-[#FF4500]"
                                : "text-[#EF4444]"
                            }
                          >
                            {overall.toFixed?.(1) ?? overall}/5
                          </span>
                        </>
                      ) : r.status === "running" ? (
                        <>
                          <span>·</span>
                          <span className="text-[#FF4500]">running</span>
                        </>
                      ) : r.status === "error" ? (
                        <>
                          <span>·</span>
                          <span className="text-[#EF4444]">error</span>
                        </>
                      ) : null}
                    </div>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onDelete(r.id);
                    }}
                    className="opacity-0 group-hover:opacity-100 text-[rgb(var(--nf-text-3))] hover:text-[#EF4444] transition-opacity"
                    aria-label="delete run"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </aside>
  );
}
