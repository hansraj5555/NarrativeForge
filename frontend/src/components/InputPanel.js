import { useState, useRef, useEffect } from "react";
import { INPUT } from "@/constants/testIds";
import { Upload, Link as LinkIcon, FileText, Sparkles, Loader2 } from "lucide-react";

const FORMATS = [
  { id: "twitter_thread", label: "Twitter Thread", hint: "6-10 tweets" },
  { id: "linkedin_post", label: "LinkedIn Post", hint: "~250 words" },
  { id: "youtube_script", label: "YouTube Script", hint: "~500 words" },
];

const TABS = [
  { id: "text", label: "Paste Text", icon: FileText, testId: INPUT.sourceTypeText },
  { id: "url", label: "URL", icon: LinkIcon, testId: INPUT.sourceTypeUrl },
  { id: "pdf", label: "PDF", icon: Upload, testId: INPUT.sourceTypePdf },
];

const SAMPLES = {
  text: `Attention Is All You Need, published by Vaswani et al. in 2017, introduced the Transformer architecture. Unlike prior sequence models based on recurrence or convolution, the Transformer relies entirely on self-attention to model global dependencies between input and output.

Key contributions:
- Multi-head scaled dot-product attention lets the model jointly attend to information from different representation subspaces.
- Positional encodings replace recurrence, enabling parallelization across sequence positions.
- The paper reports state of the art BLEU scores on WMT 2014 English-to-German (28.4) and English-to-French (41.8) translation tasks at a fraction of the training cost of previous models.
- Training took 3.5 days on 8 P100 GPUs for the big model.

The Transformer became the foundation for BERT, GPT, and modern LLMs.`,
  url: "https://en.wikipedia.org/wiki/Transformer_(deep_learning_architecture)",
};

export default function InputPanel({ onGenerate, isStreaming, runMeta }) {
  const [tab, setTab] = useState("text");
  const [text, setText] = useState("");
  const [url, setUrl] = useState("");
  const [file, setFile] = useState(null);
  const [format, setFormat] = useState("twitter_thread");
  const fileInputRef = useRef(null);

  useEffect(() => {
    // Preload a friendly sample text on first mount for the demo
    setText(SAMPLES.text);
  }, []);

  const submit = () => {
    if (isStreaming) return;
    if (tab === "text") onGenerate({ sourceType: "text", source: text, format });
    else if (tab === "url") onGenerate({ sourceType: "url", source: url.trim(), format });
    else onGenerate({ sourceType: "pdf", file, format });
  };

  const clear = () => {
    if (tab === "text") setText("");
    else if (tab === "url") setUrl("");
    else {
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const canSubmit =
    !isStreaming &&
    ((tab === "text" && text.trim().length > 30) ||
      (tab === "url" && /^https?:\/\/\S+/i.test(url.trim())) ||
      (tab === "pdf" && file));

  return (
    <div data-testid={INPUT.panel} className="nf-fade-in">
      <div className="mb-6">
        <div className="nf-mono-label mb-2">01 · source</div>
        <h2 className="font-display text-2xl font-bold tracking-tight">
          Feed the forge
        </h2>
        <p className="text-sm text-[rgb(var(--nf-text-2))] mt-2 max-w-md">
          Paste an article, drop a URL, or upload a PDF. Four agents will extract, plan,
          write, critique — and if needed, rewrite — your piece.
        </p>
      </div>

      {/* Tab bar */}
      <div className="flex gap-px bg-[rgb(var(--nf-border))] border border-[rgb(var(--nf-border))] mb-4">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              data-testid={t.testId}
              onClick={() => setTab(t.id)}
              className={`flex-1 flex items-center justify-center gap-2 py-2.5 text-xs font-mono uppercase tracking-widest transition-colors ${
                active
                  ? "bg-[rgb(var(--nf-panel))] text-[#FF4500]"
                  : "bg-[rgb(var(--nf-bg))] text-[rgb(var(--nf-text-3))] hover:text-white"
              }`}
            >
              <Icon size={13} strokeWidth={2.2} />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Input area */}
      {tab === "text" && (
        <textarea
          data-testid={INPUT.textArea}
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={11}
          placeholder="Paste an article, transcript, or notes here..."
          className="w-full nf-panel nf-border p-4 font-mono text-[13px] leading-relaxed text-white placeholder:text-[rgb(var(--nf-text-3))] focus:outline-none focus:ring-1 focus:ring-[#FF4500] focus:border-[#FF4500] resize-y"
        />
      )}

      {tab === "url" && (
        <div className="space-y-2">
          <input
            data-testid={INPUT.urlInput}
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://example.com/article"
            className="w-full nf-panel nf-border py-3 px-4 font-mono text-[13px] text-white placeholder:text-[rgb(var(--nf-text-3))] focus:outline-none focus:ring-1 focus:ring-[#FF4500] focus:border-[#FF4500]"
          />
          <button
            onClick={() => setUrl(SAMPLES.url)}
            className="nf-mono-label hover:text-[#FF4500] transition-colors"
          >
            → use sample wikipedia article
          </button>
        </div>
      )}

      {tab === "pdf" && (
        <div
          data-testid={INPUT.pdfDropzone}
          onClick={() => fileInputRef.current?.click()}
          className="nf-panel nf-border p-8 flex flex-col items-center justify-center text-center cursor-pointer hover:border-[#FF4500] transition-colors min-h-[220px]"
        >
          <Upload size={22} className="mb-3 text-[rgb(var(--nf-text-2))]" />
          <div className="font-mono text-[13px] text-white">
            {file ? file.name : "Click to upload a PDF"}
          </div>
          <div className="nf-mono-label mt-2">max 15mb</div>
          <input
            data-testid={INPUT.pdfInput}
            ref={fileInputRef}
            type="file"
            accept="application/pdf"
            className="hidden"
            onChange={(e) => setFile(e.target.files?.[0] || null)}
          />
        </div>
      )}

      {/* Format chips */}
      <div className="mt-8">
        <div className="nf-mono-label mb-3">02 · target format</div>
        <div className="grid grid-cols-3 gap-px bg-[rgb(var(--nf-border))] border border-[rgb(var(--nf-border))]">
          {FORMATS.map((f) => {
            const active = format === f.id;
            return (
              <button
                key={f.id}
                data-testid={INPUT.formatChip(f.id)}
                onClick={() => setFormat(f.id)}
                className={`p-4 text-left transition-colors ${
                  active
                    ? "bg-[#FF4500]/10 text-[#FF4500]"
                    : "bg-[rgb(var(--nf-panel))] text-white hover:bg-[rgb(var(--nf-panel-2))]"
                }`}
              >
                <div className="font-display font-bold text-[15px] leading-tight">
                  {f.label}
                </div>
                <div className="nf-mono-label mt-1.5">{f.hint}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Actions */}
      <div className="mt-8 flex items-center gap-3">
        <button
          data-testid={INPUT.generateButton}
          disabled={!canSubmit}
          onClick={submit}
          className="group inline-flex items-center gap-2 bg-[#FF4500] hover:bg-[#E03C00] disabled:bg-[rgb(var(--nf-panel-2))] disabled:text-[rgb(var(--nf-text-3))] disabled:cursor-not-allowed text-black font-mono uppercase tracking-widest text-xs px-6 py-3.5 transition-colors nf-hard-shadow-white hover:translate-y-[-1px] hover:transition-transform"
        >
          {isStreaming ? (
            <>
              <Loader2 size={14} className="animate-spin" />
              running pipeline
            </>
          ) : (
            <>
              <Sparkles size={14} strokeWidth={2.5} />
              generate
            </>
          )}
        </button>
        <button
          data-testid={INPUT.clearButton}
          onClick={clear}
          disabled={isStreaming}
          className="nf-mono-label hover:text-white transition-colors disabled:opacity-40"
        >
          clear
        </button>
      </div>

      {runMeta && (
        <div className="mt-6 nf-panel nf-border p-4">
          <div className="nf-mono-label mb-1.5">current run · source</div>
          <div className="font-mono text-[13px] text-white truncate">
            {runMeta.title}
          </div>
        </div>
      )}
    </div>
  );
}
