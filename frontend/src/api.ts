// Every call to the backend goes through this file. Vite forwards /api to http://localhost:8000.

export type SourceType = "meeting" | "email" | "chat" | "document" | "report" | "decision";

export interface Doc {
  id: string;
  title: string;
  source_type: SourceType;
  project: string | null;
  doc_date: string | null;
  people: string[];
  summary: string | null;
  status: "processing" | "ready" | "failed";
  error: string | null;
  chars: number;
  created_at: string;
  text?: string;
  decisions?: Decision[];
}

export interface Decision {
  id: number;
  doc_id: string;
  doc_title: string;
  source_type: SourceType;
  title: string;
  decision: string;
  rationale: string | null;
  owner: string | null;
  decision_date: string | null;
  project: string | null;
  superseded_by?: number | null;
  change_reason?: string | null;
}

export interface Reference {
  reference_id: string;
  file_path: string;
}

export interface AskResult {
  answer: string;
  found: boolean;
  mode: string;
  latency_ms: number;
  references: Reference[];
  entities: { name: string; type: string; description: string }[];
  chunks: { file_path: string; content: string; reference_id?: string }[];
}

export interface GraphNode {
  id: string;
  type: string;
  description: string;
  sources: string[];
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  description: string;
  keywords: string;
  weight: number;
}

export interface Stats {
  documents: number;
  processing: number;
  decisions: number;
  queries: number;
  avg_latency_ms: number;
  by_source: { source_type: SourceType; n: number }[];
  projects: string[];
}

export interface Digest {
  headline: string;
  themes: { title: string; detail: string }[];
  changed_decisions: { topic: string; before: string; after: string; why: string }[];
  risks: { title: string; detail: string }[];
  open_questions: string[];
  recommendations: string[];
}

export interface EvalRow {
  question: string;
  expected: string;
  type: string;
  memory_answer: string;
  memory_correct: boolean;
  memory_source_hit: boolean;
  memory_seconds: number;
  keyword_top3_hit: boolean;
  keyword_first_rank: number | null;
  manual_minutes: number;
  error: string | null;
}

export interface EvalState {
  running: boolean;
  error: string | null;
  results: null | {
    ran_at: string;
    rows: EvalRow[];
    summary: {
      questions: number;
      memory_accuracy: number;
      memory_source_hit: number;
      keyword_top3_hit: number;
      avg_memory_seconds: number;
      avg_manual_minutes: number;
      multi_hop_memory_accuracy: number | null;
      multi_hop_keyword_top3_hit: number | null;
    };
  };
}

const rawBaseUrl = (import.meta.env.VITE_API_BASE_URL ?? "").trim().replace(/\/+$/, "");
const API_BASE = rawBaseUrl
  ? rawBaseUrl.endsWith("/api")
    ? rawBaseUrl
    : `${rawBaseUrl}/api`
  : "/api";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, init);
  if (!res.ok) {
    let message = `${res.status} ${res.statusText}`;
    try {
      const body = await res.json();
      message = typeof body.detail === "string" ? body.detail : JSON.stringify(body.detail ?? body);
    } catch {
      /* response was not JSON */
    }
    throw new Error(message);
  }
  return res.json() as Promise<T>;
}

const json = (body: unknown): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

export const api = {
  health: () => request<{ ok: boolean; llm_configured: boolean; model: string; provider?: string }>("/health"),
  stats: () => request<Stats>("/stats"),

  documents: () => request<Doc[]>("/documents"),
  document: (id: string) => request<Doc>(`/documents/${id}`),
  deleteDocument: (id: string) => request(`/documents/${id}`, { method: "DELETE" }),
  retryDocument: (id: string) => request<{ id: string; status: string }>(`/documents/${id}/retry`, { method: "POST" }),
  upload: (files: File[], meta: { source_type: SourceType; project: string; doc_date: string }) => {
    const form = new FormData();
    files.forEach((f) => form.append("files", f));
    form.append("source_type", meta.source_type);
    form.append("project", meta.project);
    form.append("doc_date", meta.doc_date);
    return request<{ ids: string[] }>("/documents", { method: "POST", body: form });
  },
  addText: (body: { title: string; text: string; source_type: SourceType; project: string; doc_date: string }) =>
    request<{ id: string }>("/documents/text", json(body)),
  loadDemo: () => request<{ queued: number; skipped: number }>("/demo/load", { method: "POST" }),

  ask: (question: string, mode: string, history: { role: string; content: string }[]) =>
    request<AskResult>("/ask", json({ question, mode, history })),

  graph: (label = "*", maxNodes = 300) =>
    request<{ nodes: GraphNode[]; edges: GraphEdge[]; truncated: boolean }>(
      `/graph?label=${encodeURIComponent(label)}&max_nodes=${maxNodes}`,
    ),
  graphLabels: () => request<string[]>("/graph/labels"),

  decisions: (project?: string) =>
    request<Decision[]>(`/decisions${project ? `?project=${encodeURIComponent(project)}` : ""}`),

  expertise: () => request<{ person: string; topics: string[]; count: number }[]>("/insights/expertise"),
  digest: (project?: string) => request<Digest>("/insights/digest", json({ project: project || null })),

  evalState: () => request<EvalState>("/eval"),
  runEval: () => request<{ started: boolean }>("/eval/run", { method: "POST" }),
};
