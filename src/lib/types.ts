export type Language = "en" | "km";
export type Theme = "light" | "dark";
export type ChatMode = "auto" | "rag" | "general" | "code_review";

export interface AttachedCodeFile {
  id: string;
  filename: string;
  content: string;
  language: string;
  lineCount: number;
}

export interface SourceItem {
  source: string;
  page: number;
  chunk_id: number;
  text: string;
  score: number;
}

export interface Message {
  id: number;
  conversation_id: number;
  role: "user" | "assistant";
  content: string;
  answer_mode: string;
  model_used: string;
  sources: SourceItem[];
  top_score: number;
  latency_ms: number;
  feedback: -1 | 0 | 1;
  created_at: string;
}

export interface Conversation {
  id: number;
  title: string;
  mode: string;
  created_at: string;
  updated_at: string;
  message_count: number;
}

export interface DocumentItem {
  id: number;
  filename: string;
  folder_name: string;
  content_hash: string;
  size_bytes: number;
  page_count: number;
  chunk_count: number;
  indexed_at: string;
  already_indexed?: boolean;
}

export interface UploadFileEntry {
  file: File;
  folderName: string;
}

export interface DocumentPageItem {
  page: number;
  text: string;
}

export interface DocumentContent {
  id: number;
  filename: string;
  folder_name: string;
  page_count: number;
  chunk_count: number;
  is_slide?: boolean;
  has_pdf_file?: boolean;
  pages: DocumentPageItem[];
}

export interface ModelItem {
  label: string;
  model_id: string;
  description_en: string;
  description_km: string;
  installed: boolean;
  is_curated: boolean;
}

export interface ModelsResponse {
  ollama_reachable: boolean;
  default_model: string;
  models: ModelItem[];
}

export interface ModelPullJob {
  model: string;
  state: "pulling" | "done" | "error" | "cancelled";
  status: string;
  completed: number;
  total: number;
  percent: number;
  error: string | null;
}

export interface HealthResponse {
  status: "ok";
  ollama_reachable: boolean;
  ollama_url: string;
  installed_models: string[];
  default_model: string;
  embedding_model: string;
  vector_db?: "qdrant" | "local";
  qdrant_reachable?: boolean | null;
  document_count: number;
  chunk_count: number;
}
