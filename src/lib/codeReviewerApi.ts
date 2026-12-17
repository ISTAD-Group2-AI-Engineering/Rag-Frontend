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

function formatApiDetail(detail: unknown, fallback: string): string {
  if (typeof detail === "string" && detail.trim()) return detail.trim();
  if (Array.isArray(detail) && detail.length > 0) {
    const parts = detail
      .map((item) => {
        if (typeof item === "string") return item;
        if (item && typeof item === "object") {
          const rec = item as Record<string, unknown>;
          const msg = typeof rec.msg === "string" ? rec.msg : "";
          const loc = Array.isArray(rec.loc)
            ? rec.loc
                .filter((p) => p !== "body")
                .map(String)
                .join(".")
            : "";
          if (msg) return loc ? `${loc}: ${msg}` : msg;
        }
        return "";
      })
      .filter(Boolean);
    if (parts.length > 0) return parts.join("; ");
  }
  if (detail && typeof detail === "object") {
    const rec = detail as Record<string, unknown>;
    if (typeof rec.message === "string" && rec.message.trim()) return rec.message.trim();
    if (typeof rec.msg === "string" && rec.msg.trim()) return rec.msg.trim();
  }
  return fallback;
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
      if (body?.detail !== undefined) detail = formatApiDetail(body.detail, detail);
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

const GH_SKIP_DIRS = new Set([
  ".git",
  ".github",
  ".idea",
  ".vscode",
  ".next",
  ".nuxt",
  ".pytest_cache",
  ".venv",
  "venv",
  "node_modules",
  "dist",
  "build",
  "out",
  "target",
  "vendor",
  "coverage",
  "__pycache__",
]);

const GH_SKIP_FILES = new Set([
  "package-lock.json",
  "yarn.lock",
  "pnpm-lock.yaml",
  "poetry.lock",
  "cargo.lock",
]);

const GH_EXT_LANG: Record<string, string> = {
  py: "python",
  js: "javascript",
  mjs: "javascript",
  cjs: "javascript",
  jsx: "jsx",
  ts: "typescript",
  tsx: "tsx",
  java: "java",
  kt: "kotlin",
  go: "go",
  rs: "rust",
  c: "c",
  h: "c",
  cpp: "cpp",
  cs: "csharp",
  php: "php",
  rb: "ruby",
  swift: "swift",
  sql: "sql",
  sh: "bash",
  yaml: "yaml",
  yml: "yaml",
  json: "json",
  toml: "toml",
  html: "html",
  css: "css",
  scss: "scss",
  md: "markdown",
};

function parseClientGitHubUrl(rawUrl: string): {
  owner: string;
  repo: string;
  kind: "repo" | "tree" | "blob";
  branch: string | null;
  path: string;
} {
  let clean = rawUrl.trim();
  if (!clean) throw new Error("Please enter a GitHub URL.");
  if (!/^https?:\/\//i.test(clean)) clean = `https://${clean}`;
  let parsed: URL;
  try {
    parsed = new URL(clean);
  } catch {
    throw new Error("Invalid GitHub URL format.");
  }
  const host = parsed.hostname.toLowerCase();
  if (host !== "github.com" && host !== "www.github.com") {
    throw new Error("Only github.com URLs are supported (e.g. https://github.com/owner/repo).");
  }
  const parts = parsed.pathname.split("/").filter(Boolean);
  if (parts.length < 2) {
    throw new Error("Invalid GitHub URL. Expected https://github.com/owner/repo.");
  }
  const owner = parts[0];
  const repo = parts[1].endsWith(".git") ? parts[1].slice(0, -4) : parts[1];
  if (parts.length >= 4 && (parts[2] === "tree" || parts[2] === "blob")) {
    return {
      owner,
      repo,
      kind: parts[2],
      branch: parts[3],
      path: parts.slice(4).join("/"),
    };
  }
  return { owner, repo, kind: "repo", branch: null, path: "" };
}

async function fetchGitHubDirect(payload: {
  url: string;
  branch?: string;
  subpath?: string;
  max_files?: number;
}): Promise<GitHubFetchResult> {
  const parsed = parseClientGitHubUrl(payload.url);
  const slug = `${parsed.owner}/${parsed.repo}`;
  const maxFiles = Math.max(1, Math.min(payload.max_files ?? 15, 25));
  let branch = (payload.branch || parsed.branch || "").trim();
  const subpath = (payload.subpath ?? parsed.path ?? "").replace(/^\/+|\/+$/g, "");

  if (!branch) {
    const metaRes = await fetch(`https://api.github.com/repos/${slug}`, {
      headers: { Accept: "application/vnd.github+json" },
    });
    if (metaRes.status === 404) {
      throw new Error(`Repository "${slug}" was not found or is private on GitHub.`);
    }
    if (metaRes.status === 403) {
      throw new Error("GitHub API rate limit reached. Please wait a minute or try again.");
    }
    if (!metaRes.ok) {
      throw new Error(`Could not load GitHub repository (${metaRes.status}).`);
    }
    const meta = (await metaRes.json()) as { default_branch?: string };
    branch = meta.default_branch || "main";
  }

  // Single file URL (/blob/branch/path)
  if (parsed.kind === "blob" && subpath) {
    const rawRes = await fetch(`https://raw.githubusercontent.com/${slug}/${branch}/${subpath}`);
    if (!rawRes.ok) {
      throw new Error(`File "${subpath}" was not found on branch "${branch}".`);
    }
    const content = await rawRes.text();
    const ext = subpath.split(".").pop()?.toLowerCase() ?? "";
    return {
      repo: slug,
      branch,
      subpath,
      total_matched: 1,
      skipped_count: 0,
      files: [
        {
          filename: subpath,
          content,
          language: GH_EXT_LANG[ext] || "text",
          line_count: Math.max(1, content.split("\n").length),
          size_bytes: new Blob([content]).size,
        },
      ],
    };
  }

  // Repository or folder tree
  const treeRes = await fetch(
    `https://api.github.com/repos/${slug}/git/trees/${encodeURIComponent(branch)}?recursive=1`,
    { headers: { Accept: "application/vnd.github+json" } },
  );
  if (treeRes.status === 404) {
    throw new Error(`Branch "${branch}" was not found in "${slug}".`);
  }
  if (treeRes.status === 403) {
    throw new Error("GitHub API rate limit reached. Please try again shortly.");
  }
  if (!treeRes.ok) {
    throw new Error(`Could not read repository file tree (${treeRes.status}).`);
  }
  const treeJson = (await treeRes.json()) as {
    tree?: { path?: string; type?: string; size?: number }[];
  };
  const prefix = subpath ? `${subpath}/` : "";
  const candidates = (treeJson.tree || []).filter((item) => {
    if (item.type !== "blob" || !item.path) return false;
    if (prefix && !item.path.startsWith(prefix) && item.path !== subpath) return false;
    const size = item.size ?? 0;
    if (size <= 0 || size > 120_000) return false;
    const segs = item.path.split("/");
    for (let i = 0; i < segs.length - 1; i += 1) {
      if (GH_SKIP_DIRS.has(segs[i].toLowerCase())) return false;
    }
    const base = segs[segs.length - 1].toLowerCase();
    if (GH_SKIP_FILES.has(base) || base.endsWith(".min.js") || base.endsWith(".min.css")) {
      return false;
    }
    const ext = base.includes(".") ? base.split(".").pop() || "" : "";
    return ext in GH_EXT_LANG || base === "dockerfile" || base === "makefile";
  });

  if (candidates.length === 0) {
    throw new Error("No supported source code files found in that GitHub repository or folder.");
  }

  // Prioritize source code over docs/configs and tests
  candidates.sort((a, b) => {
    const rank = (p: string) => {
      const l = p.toLowerCase();
      const cfg = l.endsWith(".md") || l.endsWith(".json") || l.endsWith(".yml") || l.endsWith(".yaml") ? 1 : 0;
      const tst = l.includes("test") || l.includes("spec") ? 1 : 0;
      return cfg * 2 + tst;
    };
    const diff = rank(a.path || "") - rank(b.path || "");
    return diff !== 0 ? diff : (a.path || "").localeCompare(b.path || "");
  });

  const selected = candidates.slice(0, maxFiles);
  const fetched: GitHubFetchedFile[] = [];
  await Promise.all(
    selected.map(async (item) => {
      const path = item.path || "";
      try {
        const res = await fetch(`https://raw.githubusercontent.com/${slug}/${branch}/${path}`);
        if (!res.ok) return;
        const content = await res.text();
        if (!content.trim() || content.includes("\u0000")) return;
        const ext = path.split(".").pop()?.toLowerCase() ?? "";
        fetched.push({
          filename: path,
          content,
          language: GH_EXT_LANG[ext] || "text",
          line_count: Math.max(1, content.split("\n").length),
          size_bytes: item.size ?? content.length,
        });
      } catch {
        // skip single failed file
      }
    }),
  );

  if (fetched.length === 0) {
    throw new Error("Could not download readable source code files from GitHub.");
  }
  fetched.sort((a, b) => a.filename.localeCompare(b.filename));

  return {
    repo: slug,
    branch,
    subpath,
    total_matched: candidates.length,
    skipped_count: Math.max(0, candidates.length - fetched.length),
    files: fetched,
  };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function openPrintablePdfFallback(review: CodeReviewRecord): void {
  const win = window.open("", "_blank", "width=960,height=800");
  if (!win) {
    throw new Error("Pop-up blocked. Please allow pop-ups or redeploy the backend for direct PDF download.");
  }
  const findingsHtml = (review.findings || [])
    .map(
      (f, idx) => `
      <div style="border:1px solid #cbd5e1;border-left:4px solid #6d28d9;padding:10px 12px;margin-bottom:8px;border-radius:6px;">
        <div style="font-weight:700;font-size:13px;">#${idx + 1} [${escapeHtml(f.severity.toUpperCase())}] ${escapeHtml(f.title)} ${f.line ? `(Line ${f.line})` : ""}</div>
        ${f.description ? `<p style="margin:4px 0;font-size:12px;color:#334155;">${escapeHtml(f.description)}</p>` : ""}
        ${f.suggestion ? `<p style="margin:4px 0 0;font-size:12px;color:#15803d;"><b>Fix:</b> ${escapeHtml(f.suggestion)}</p>` : ""}
      </div>`,
    )
    .join("");
  win.document.write(`<!doctype html><html><head><title>${escapeHtml(review.title)}</title>
    <style>body{font-family:system-ui,sans-serif;padding:28px;color:#0f172a;line-height:1.5}pre{background:#f1f5f9;padding:12px;border-radius:8px;overflow:auto;font-size:11px}</style>
    </head><body>
    <h1 style="margin:0 0 6px;color:#1e1b4b;">${escapeHtml(review.title)}</h1>
    <p style="margin:0 0 16px;font-size:12px;color:#475569;">Score: <b>${review.overall_score}/100</b> · Verdict: <b>${escapeHtml(review.verdict)}</b> · Model: ${escapeHtml(review.model_used)}</p>
    ${review.summary ? `<p style="background:#f8fafc;border:1px solid #cbd5e1;padding:10px 12px;border-radius:8px;font-size:13px;">${escapeHtml(review.summary)}</p>` : ""}
    ${findingsHtml ? `<h2>Findings (${review.findings.length})</h2>${findingsHtml}` : ""}
    ${review.patched_code ? `<h2>Fixed Code</h2><pre><code>${escapeHtml(review.patched_code)}</code></pre>` : ""}
    <script>window.onload=function(){window.print();};</script>
    </body></html>`);
  win.document.close();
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

  async fetchGitHub(payload: {
    url: string;
    branch?: string;
    subpath?: string;
    max_files?: number;
  }): Promise<GitHubFetchResult> {
    try {
      return await requestJson<GitHubFetchResult>("/api/agent/github/fetch", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message.toLowerCase() : "";
      // If backend hasn't deployed /api/agent/github/fetch yet (404 Not Found), fall back directly to GitHub public REST API
      if (msg === "not found" || msg.includes("404")) {
        return fetchGitHubDirect(payload);
      }
      throw err;
    }
  },

  getReviewPdfUrl: (reviewId: number) => `${API_BASE}/api/agent/reviews/${reviewId}/report.pdf`,

  async downloadReviewPdf(
    reviewId: number,
    fallbackFilename?: string,
    reviewRecord?: CodeReviewRecord,
  ): Promise<void> {
    const res = await fetch(`${API_BASE}/api/agent/reviews/${reviewId}/report.pdf`);
    if (!res.ok) {
      if (res.status === 404 && reviewRecord) {
        openPrintablePdfFallback(reviewRecord);
        return;
      }
      let detail = `Could not generate PDF report (${res.status})`;
      try {
        const body = await res.json();
        if (body?.detail !== undefined) detail = formatApiDetail(body.detail, detail);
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
        if (body?.detail !== undefined) detail = formatApiDetail(body.detail, detail);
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
