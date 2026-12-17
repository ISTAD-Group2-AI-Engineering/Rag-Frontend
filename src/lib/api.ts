import type {
  ChatMode,
  Conversation,
  DocumentContent,
  DocumentItem,
  HealthResponse,
  Language,
  Message,
  ModelPullJob,
  ModelsResponse,
  SourceItem,
  UploadFileEntry,
} from "./types";

const API_BASE = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/\/$/, "");

export type ApiErrorKind = "network" | "ollama_offline" | "model_missing" | "server";

export class ApiError extends Error {
  kind: ApiErrorKind;
  status?: number;

  constructor(message: string, kind: ApiErrorKind = "server", status?: number) {
    super(message);
    this.name = "ApiError";
    this.kind = kind;
    this.status = status;
  }
}

function classifyServerError(status: number, detail: string): ApiError {
  const lower = detail.toLowerCase();
  if (status === 503 || lower.includes("connect to ollama")) {
    return new ApiError(detail, "ollama_offline", status);
  }
  if (status === 404 && (lower.includes("not pulled") || lower.includes("model"))) {
    return new ApiError(detail, "model_missing", status);
  }
  return new ApiError(detail, "server", status);
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers: {
        ...(init?.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
        ...(init?.headers || {}),
      },
    });
  } catch (err) {
    if ((err as Error)?.name === "AbortError") throw err;
    throw new ApiError("Cannot reach backend server.", "network");
  }

  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.detail) detail = String(data.detail);
    } catch {
      // ignore non-json errors
    }
    throw classifyServerError(res.status, detail);
  }

  if (res.status === 204) {
    return undefined as T;
  }
  return res.json() as Promise<T>;
}

export const api = {
  health: () => request<HealthResponse>("/api/health"),

  listModels: () => request<ModelsResponse>("/api/models"),

  pullModel: (model: string) =>
    request<ModelPullJob>("/api/models/pull", {
      method: "POST",
      body: JSON.stringify({ model }),
    }),

  getModelPullStatus: () => request<ModelPullJob[]>("/api/models/pull/status"),

  cancelModelPull: (model: string) =>
    request<ModelPullJob>("/api/models/pull/cancel", {
      method: "POST",
      body: JSON.stringify({ model }),
    }),

  deleteModel: (model: string) =>
    request<void>(`/api/models/${encodeURIComponent(model)}`, { method: "DELETE" }),

  listDocuments: () => request<DocumentItem[]>("/api/documents"),

  getDocumentContent: (docId: number) =>
    request<DocumentContent>(`/api/documents/${docId}/content`),

  getDocumentPageImageUrl: (docId: number, pageNumber: number) =>
    `${API_BASE}/api/documents/${docId}/pages/${pageNumber}/image`,

  uploadDocument: (file: File, folderName = "") => {
    const form = new FormData();
    form.append("file", file);
    if (folderName) {
      form.append("folder_name", folderName);
    }
    return request<DocumentItem>("/api/documents/upload", {
      method: "POST",
      body: form,
    });
  },

  uploadDocumentsBatch: (entries: UploadFileEntry[]) => {
    const form = new FormData();
    for (const entry of entries) {
      form.append("files", entry.file);
      form.append("folder_names", entry.folderName || "");
    }
    return request<{ uploaded: DocumentItem[]; errors: { filename: string; detail: string }[] }>(
      "/api/documents/upload-batch",
      {
        method: "POST",
        body: form,
      },
    );
  },

  deleteDocument: (docId: number) =>
    request<void>(`/api/documents/${docId}`, { method: "DELETE" }),

  listConversations: () => request<Conversation[]>("/api/conversations"),

  createConversation: (title: string, mode: ChatMode) =>
    request<Conversation>("/api/conversations", {
      method: "POST",
      body: JSON.stringify({ title, mode }),
    }),

  renameConversation: (conversationId: number, title: string) =>
    request<Conversation>(`/api/conversations/${conversationId}`, {
      method: "PATCH",
      body: JSON.stringify({ title }),
    }),

  deleteConversation: (conversationId: number) =>
    request<void>(`/api/conversations/${conversationId}`, { method: "DELETE" }),

  getMessages: (conversationId: number) =>
    request<Message[]>(`/api/conversations/${conversationId}/messages`),

  setFeedback: (messageId: number, value: -1 | 0 | 1) =>
    request<void>(`/api/messages/${messageId}/feedback`, {
      method: "POST",
      body: JSON.stringify({ value }),
    }),
};

export interface StreamMetaEvent {
  conversation_id: number;
  conversation_title: string;
  user_message: Message;
  answer_mode: string;
  model_used: string;
  sources: SourceItem[];
}

export interface StreamChatParams {
  conversation_id: number | null;
  message: string;
  model: string;
  mode: ChatMode;
  language: Language;
  top_k?: number;
  min_score?: number;
  doc_ids?: number[];
  signal?: AbortSignal;
  onMeta?: (meta: StreamMetaEvent) => void;
  onToken?: (token: string) => void;
  onDone?: (assistantMessage: Message) => void;
  onError?: (detail: string) => void;
}

export async function streamChat(params: StreamChatParams): Promise<void> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}/api/chat/stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: params.signal,
      body: JSON.stringify({
        conversation_id: params.conversation_id,
        message: params.message,
        model: params.model,
        mode: params.mode,
        language: params.language,
        ...(params.top_k !== undefined ? { top_k: params.top_k } : {}),
        ...(params.min_score !== undefined ? { min_score: params.min_score } : {}),
        ...(params.doc_ids && params.doc_ids.length > 0 ? { doc_ids: params.doc_ids } : {}),
      }),
    });
  } catch (err) {
    if ((err as Error)?.name === "AbortError") throw err;
    throw new ApiError("Cannot reach backend server.", "network");
  }

  if (!res.ok || !res.body) {
    let detail = `Chat request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.detail) detail = String(data.detail);
    } catch {
      // ignore
    }
    throw classifyServerError(res.status, detail);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const events = buffer.split("\n\n");
    buffer = events.pop() || "";

    for (const rawEvent of events) {
      const lines = rawEvent.split("\n");
      let eventType = "message";
      let dataStr = "";

      for (const line of lines) {
        if (line.startsWith("event:")) {
          eventType = line.slice(6).trim();
        } else if (line.startsWith("data:")) {
          dataStr += line.slice(5).trim();
        }
      }

      if (!dataStr) continue;
      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(dataStr);
      } catch {
        continue;
      }

      if (eventType === "meta") {
        params.onMeta?.(parsed as unknown as StreamMetaEvent);
      } else if (eventType === "token" && typeof parsed.token === "string") {
        params.onToken?.(parsed.token);
      } else if (eventType === "done" && parsed.assistant_message) {
        params.onDone?.(parsed.assistant_message as Message);
      } else if (eventType === "error") {
        const detail = typeof parsed.detail === "string" ? parsed.detail : "Generation failed.";
        params.onError?.(detail);
      }
    }
  }
}
