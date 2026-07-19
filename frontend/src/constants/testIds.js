// Central catalog of data-testid values used across NarrativeForge

export const APP = {
  root: "app-root",
  brand: "app-brand",
  githubLink: "app-github-link",
  themeBadge: "app-theme-badge",
};

export const SIDEBAR = {
  container: "history-sidebar",
  newRunButton: "history-new-run-btn",
  runItem: (id) => `history-run-${id}`,
  emptyState: "history-empty-state",
};

export const INPUT = {
  panel: "input-panel",
  sourceTypeText: "source-tab-text",
  sourceTypeUrl: "source-tab-url",
  sourceTypePdf: "source-tab-pdf",
  textArea: "source-text-input",
  urlInput: "source-url-input",
  pdfInput: "source-pdf-input",
  pdfDropzone: "source-pdf-dropzone",
  formatChip: (id) => `format-chip-${id}`,
  generateButton: "generate-button",
  clearButton: "clear-input-button",
};

export const PIPELINE = {
  timeline: "agent-timeline",
  node: (agent) => `timeline-node-${agent}`,
  nodeStatus: (agent) => `timeline-node-status-${agent}`,
  liveIndicator: "pipeline-live-indicator",
};

export const OUTPUT = {
  panel: "output-panel",
  finalText: "final-output-text",
  copyButton: "copy-output-button",
  emptyState: "output-empty-state",
  scoreCard: (name) => `score-card-${name}`,
  scoreOverall: "score-overall",
  rewroteBadge: "rewrote-badge",
};

export const TRACE = {
  container: "trace-viewer",
  step: (agent) => `trace-step-${agent}`,
  stepToggle: (agent) => `trace-step-toggle-${agent}`,
};
