import { APP } from "@/constants/testIds";
import { Flame } from "lucide-react";

export default function AppHeader() {
  return (
    <header
      className="flex items-center justify-between px-6 lg:px-8 py-3.5 border-b border-[rgb(var(--nf-border))] bg-[rgb(var(--nf-bg))]"
      data-testid={APP.brand}
    >
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 flex items-center justify-center bg-[#FF4500] text-black nf-hard-shadow-white/0">
          <Flame size={16} strokeWidth={2.5} />
        </div>
        <div>
          <div className="font-display font-black text-[15px] leading-none tracking-tight">
            NarrativeForge
          </div>
          <div className="nf-mono-label mt-1">agentic · content · pipeline</div>
        </div>
      </div>

      <div className="hidden md:flex items-center gap-4">
        <span
          data-testid={APP.themeBadge}
          className="nf-mono-label border border-[rgb(var(--nf-border))] px-2.5 py-1.5"
        >
          v0.1 · Gemini 2.5 Flash
        </span>
        <a
          data-testid={APP.githubLink}
          href="https://github.com"
          target="_blank"
          rel="noreferrer"
          className="nf-mono-label hover:text-[#FF4500] transition-colors"
        >
          docs ↗
        </a>
      </div>
    </header>
  );
}
