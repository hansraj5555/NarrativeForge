import axios from "axios";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || "http://localhost:8000";
export const API = `${BACKEND_URL}/api`;

export const http = axios.create({
  baseURL: API,
  timeout: 60000,
});

export async function createTextRun({ sourceType, source, format }) {
  const { data } = await http.post("/runs", {
    source_type: sourceType,
    source,
    format,
  });
  return data;
}

export async function uploadPdfRun({ file, format }) {
  const form = new FormData();
  form.append("file", file);
  form.append("format", format);
  const { data } = await http.post("/runs/upload", form, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return data;
}

export async function listRuns() {
  const { data } = await http.get("/runs");
  return data.runs;
}

export async function getRun(id) {
  const { data } = await http.get(`/runs/${id}`);
  return data;
}

export async function deleteRun(id) {
  const { data } = await http.delete(`/runs/${id}`);
  return data;
}

export function openRunStream(runId, handlers) {
  const url = `${API}/runs/${runId}/stream`;
  const es = new EventSource(url);

  const attach = (name, cb) => {
    if (cb) es.addEventListener(name, (e) => {
      try {
        const data = e.data ? JSON.parse(e.data) : {};
        cb(data);
      } catch (err) {
        console.warn("SSE parse failed", name, err);
      }
    });
  };
  attach("agent_start", handlers.onAgentStart);
  attach("agent_end", handlers.onAgentEnd);
  attach("agent_error", handlers.onAgentError);
  attach("pipeline_done", handlers.onPipelineDone);
  attach("pipeline_error", handlers.onPipelineError);
  attach("snapshot", handlers.onSnapshot);
  attach("done", () => {
    handlers.onDone && handlers.onDone();
    es.close();
  });

  es.onerror = (err) => {
    console.error("SSE error", err);
    handlers.onError && handlers.onError(err);
    es.close();
  };
  return () => es.close();
}
