import type { DocumentItem, Language, SourceItem } from "./types";

const API_BASE = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/\/$/, "");

export type ReviewProvider = "auto" | "ollama" | "anthropic";
export type ReviewStrictness = "lenient" | "balanced" | "strict";
export type FindingSeverity = "critical" | "high" | "medium" | "low" | "info";

export interface CodeFilePayload {
  filename: string;
  content: string;
  language?: string;
}

export interface ReviewFinding {
  file: string;
  line: number | null;
  severity: FindingSeverity;
  category: string;
  title: string;
  description: string;
  suggestion: string;
  source_citation: string;
}

export interface AgentStepEvent {
  step: string;
  status: string;
  summary: string;
  duration_ms: number;
}

export interface CodeReviewRecord {
  id: number;
  conversation_id: number | null;
  title: string;
  input_type: string;
  code_language: string;
  filenames: string[];
  provider: string;
  model_used: string;
  verdict: "approve" | "comment" | "request_changes" | string;
  overall_score: number;
  summary: string;
  review_markdown: string;
  patched_code: string;
  findings: ReviewFinding[];
  sources: SourceItem[];
  trace: AgentStepEvent[];
  latency_ms: number;
  created_at: string;
}

export interface AgentCapabilities {
  agent: string;
  default_provider: string;
  default_model: string;
  providers: {
    ollama: {
      available: boolean;
      default_model: string;
      installed_models: string[];
    };
    anthropic: {
      configured: boolean;
      default_model: string;
    };
  };
  rag: {
    indexed_pdf_docs: number;
    indexed_code_files: number;
    total_chunks: number;
    vector_db: string;
  };
  supported_focus: string[];
  supported_strictness: string[];
  supported_inputs: string[];
}

export interface ReviewStreamMeta {
  provider: string;
  model_used: string;
  input_type: string;
  code_language: string;
  filenames: string[];
  static_signal_count: number;
  guideline_hit_count: number;
  codebase_hit_count: number;
  sources: SourceItem[];
}

export interface GitHubFetchedFile {
  filename: string;
  content: string;
  language: string;
  line_count: number;
  size_bytes: number;
}

export interface GitHubFetchResult {
  repo: string;
  branch: string;
  subpath: string;
  total_matched: number;
  skipped_count: number;
  files: GitHubFetchedFile[];
}

export interface CodeReviewRequestPayload {
  code?: string;
  filename?: string;
  code_language?: string;
  files?: CodeFilePayload[];
  diff?: string;
  title?: string;
  focus?: string[];
  strictness?: ReviewStrictness;
  instructions?: string;
  language?: Language;
  provider?: ReviewProvider;
  model?: string;
  include_rag?: boolean;
  include_static_analysis?: boolean;
  top_k?: number;
  min_score?: number;
  doc_ids?: number[];
  conversation_id?: number | null;
  save_to_conversation?: boolean;
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      ...(init?.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      ...(init?.headers || {}),
    },
  });

  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (body?.detail) detail = String(body.detail);
    } catch {
      // ignore non-JSON body
    }
    throw new Error(detail);
  }

  if (res.status === 204) {
    return undefined as T;
  }
  return res.json() as Promise<T>;
}

export const codeReviewerApi = {
  capabilities: () => requestJson<AgentCapabilities>("/api/agent/capabilities"),

  listReviews: (limit = 40) =>
    requestJson<CodeReviewRecord[]>(`/api/agent/reviews?limit=${limit}`),

  getReview: (reviewId: number) =>
    requestJson<CodeReviewRecord>(`/api/agent/reviews/${reviewId}`),

  deleteReview: (reviewId: number) =>
    requestJson<void>(`/api/agent/reviews/${reviewId}`, { method: "DELETE" }),

  listCodebaseDocuments: () =>
    requestJson<DocumentItem[]>("/api/documents?doc_type=code"),

  uploadCodebaseFiles: (files: File[]) => {
    const form = new FormData();
    for (const file of files) {
      form.append("files", file);
      form.append("folder_names", "");
    }
    return requestJson<{
      uploaded: DocumentItem[];
      errors: { filename: string; detail: string }[];
    }>("/api/codebase/upload-batch", {
      method: "POST",
      body: form,
    });
  },

  deleteDocument: (docId: number) =>
    requestJson<void>(`/api/documents/${docId}`, { method: "DELETE" }),

  fetchGitHub: (payload: {
    url: string;
    branch?: string;
    subpath?: string;
    max_files?: number;
  }) =>
    requestJson<GitHubFetchResult>("/api/agent/github/fetch", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getReviewPdfUrl: (reviewId: number) => `${API_BASE}/api/agent/reviews/${reviewId}/report.pdf`,

  async downloadReviewPdf(reviewId: number, fallbackFilename?: string): Promise<void> {
    const res = await fetch(`${API_BASE}/api/agent/reviews/${reviewId}/report.pdf`);
    if (!res.ok) {
      let detail = `Could not generate PDF report (${res.status})`;
      try {
        const body = await res.json();
        if (body?.detail) detail = String(body.detail);
      } catch {
        // ignore non-json
      }
      throw new Error(detail);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fallbackFilename || `code-review-report-${reviewId}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },

  reviewUploadedFiles: (params: {
    files: File[];
    instructions?: string;
    strictness?: ReviewStrictness;
    language?: Language;
    provider?: ReviewProvider;
    model?: string;
    includeRag?: boolean;
  }) => {
    const form = new FormData();
    for (const file of params.files) {
      form.append("files", file);
    }
    if (params.instructions) form.append("instructions", params.instructions);
    if (params.strictness) form.append("strictness", params.strictness);
    if (params.language) form.append("language", params.language);
    if (params.provider) form.append("provider", params.provider);
    if (params.model) form.append("model", params.model);
    form.append("include_rag", String(params.includeRag ?? true));

    return requestJson<CodeReviewRecord>("/api/agent/review/upload", {
      method: "POST",
      body: form,
    });
  },

  async streamReview(
    payload: CodeReviewRequestPayload,
    callbacks: {
      onStep?: (step: AgentStepEvent) => void;
      onMeta?: (meta: ReviewStreamMeta) => void;
      onToken?: (token: string) => void;
      onDone?: (review: CodeReviewRecord) => void;
      onError?: (detail: string) => void;
    },
    signal?: AbortSignal,
  ): Promise<void> {
    const res = await fetch(`${API_BASE}/api/agent/review/stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal,
    });

    if (!res.ok) {
      let detail = `Review request failed (${res.status})`;
      try {
        const body = await res.json();
        if (body?.detail) detail = String(body.detail);
      } catch {
        // ignore non-json
      }
      throw new Error(detail);
    }

    if (!res.body) {
      throw new Error("Streaming response body is unavailable.");
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    const handleFrame = (frame: string) => {
      const lines = frame.split("\n");
      let eventName = "message";
      const dataLines: string[] = [];

      for (const rawLine of lines) {
        const line = rawLine.trimEnd();
        if (line.startsWith("event:")) {
          eventName = line.slice(6).trim();
        } else if (line.startsWith("data:")) {
          dataLines.push(line.slice(5).trim());
        }
      }

      const rawData = dataLines.join("\n");
      if (!rawData) return;

      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(rawData) as Record<string, unknown>;
      } catch {
        return;
      }

      if (eventName === "step") {
        callbacks.onStep?.(parsed as unknown as AgentStepEvent);
      } else if (eventName === "meta") {
        callbacks.onMeta?.(parsed as unknown as ReviewStreamMeta);
      } else if (eventName === "token") {
        const token = typeof parsed.token === "string" ? parsed.token : "";
        if (token) callbacks.onToken?.(token);
      } else if (eventName === "done") {
        if (parsed.review) {
          callbacks.onDone?.(parsed.review as CodeReviewRecord);
        }
      } else if (eventName === "error") {
        const detail = typeof parsed.detail === "string" ? parsed.detail : "Code review failed.";
        callbacks.onError?.(detail);
      }
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const parts = buffer.split("\n\n");
      buffer = parts.pop() || "";
      for (const part of parts) {
        if (part.trim()) handleFrame(part);
      }
    }

    if (buffer.trim()) {
      handleFrame(buffer);
    }
  },
};
