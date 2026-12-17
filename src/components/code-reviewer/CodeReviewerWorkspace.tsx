"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Bug,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Code2,
  Columns2,
  Copy,
  Database,
  Download,
  FileCode2,
  FileDown,
  FolderUp,
  Gauge,
  GitBranch,
  History,
  Loader2,
  Moon,
  Play,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Square,
  Sun,
  Trash2,
  Upload,
  Wand2,
  X,
  Zap,
} from "lucide-react";
import { ModelSelector } from "@/components/ModelSelector";
import {
  markdownCodeComponents,
  SyntaxHighlightedCode,
} from "@/components/SyntaxCodeBlock";
import { useAppSettings } from "@/context/AppSettingsContext";
import { extractDropEntries, folderFromRelativePath } from "@/lib/fileDrop";
import type { DocumentItem, ModelItem, SourceItem } from "@/lib/types";
import {
  codeReviewerApi,
  type AgentCapabilities,
  type AgentStepEvent,
  type CodeFilePayload,
  type CodeReviewRecord,
  type FindingSeverity,
  type ReviewFinding,
  type ReviewStrictness,
} from "@/lib/codeReviewerApi";

interface WorkspaceCodeFile {
  id: string;
  filename: string;
  content: string;
  language: string;
  selected: boolean;
}

interface SamplePreset {
  id: string;
  labelEn: string;
  labelKm: string;
  filename: string;
  code: string;
  noteEn: string;
  noteKm: string;
}

export interface CodeReviewerWorkspaceProps {
  embedded?: boolean;
  onReviewCreated?: () => void;
}

const SAMPLE_PRESETS: SamplePreset[] = [
  {
    id: "python-sqli",
    labelEn: "Python · SQLi & Secrets",
    labelKm: "Python · សុវត្ថិភាព",
    filename: "orders_service.py",
    noteEn: "Focus on SQL injection, hardcoded secrets, and exception handling",
    noteKm: "ផ្តោតលើ SQL injection លេខសម្ងាត់ និងការគ្រប់គ្រងកំហុស",
    code: `import sqlite3

API_KEY = "sk-live-hardcoded-demo-key-987654321"

def get_user_orders(db_path: str, username: str, cache=[]):
    conn = sqlite3.connect(db_path)
    try:
        query = "SELECT * FROM orders WHERE username = '" + username + "'"
        rows = conn.execute(query).fetchall()
        cache.extend(rows)
        return rows
    except:
        return []
`,
  },
  {
    id: "ts-async",
    labelEn: "TypeScript · Async Fetch",
    labelKm: "TypeScript · Async",
    filename: "userClient.ts",
    noteEn: "Check HTTP error handling, null safety, and request timeouts",
    noteKm: "ពិនិត្យការគ្រប់គ្រងកំហុស HTTP និង null safety",
    code: `export async function loadUserProfile(userId: string) {
  const res = await fetch("/api/users/" + userId);
  const data = await res.json();
  localStorage.setItem("last_user_token", data.secretToken);
  return {
    name: data.user.name.toUpperCase(),
    email: data.user.email.trim(),
  };
}
`,
  },
  {
    id: "py-perf",
    labelEn: "Python · Loop Performance",
    labelKm: "Python · ល្បឿន",
    filename: "dedupe.py",
    noteEn: "Optimize time complexity and improve readability",
    noteKm: "បង្កើនល្បឿនដំណើរការ និងភាពស្អាតនៃកូដ",
    code: `def find_duplicates(items):
    dups = []
    for i in range(len(items)):
        for j in range(i + 1, len(items)):
            if items[i] == items[j] and items[i] not in dups:
                dups.append(items[i])
    return dups
`,
  },
];

const FOCUS_OPTIONS = [
  { id: "bugs", labelEn: "Bugs", labelKm: "កំហុសកូដ", icon: Bug },
  { id: "security", labelEn: "Security", labelKm: "សុវត្ថិភាព", icon: ShieldAlert },
  { id: "performance", labelEn: "Performance", labelKm: "ល្បឿន", icon: Zap },
  { id: "guidelines", labelEn: "Guidelines", labelKm: "គោលការណ៍", icon: BookOpen },
] as const;

const STRICTNESS_OPTIONS: { id: ReviewStrictness; labelEn: string; labelKm: string }[] = [
  { id: "lenient", labelEn: "Lenient", labelKm: "ធូរស្រាល" },
  { id: "balanced", labelEn: "Balanced", labelKm: "តុល្យភាព" },
  { id: "strict", labelEn: "Strict", labelKm: "តឹងរ៉ឹង" },
];

const SUPPORTED_CODE_EXTS = new Set([
  "py", "pyi", "js", "mjs", "cjs", "jsx", "ts", "tsx", "java", "kt", "go", "rs",
  "c", "h", "cpp", "cc", "hpp", "cs", "php", "rb", "swift", "scala", "sql",
  "sh", "bash", "ps1", "yaml", "yml", "json", "toml", "xml", "html", "css",
  "scss", "md", "dockerfile", "diff", "patch",
]);

const SKIP_FOLDER_SEGMENTS = new Set([
  "node_modules", ".git", ".next", ".nuxt", "dist", "build", "out",
  "__pycache__", ".venv", "venv", ".pytest_cache", ".idea", ".vscode",
  "target", "vendor", "coverage",
]);

const SKIP_LOCKFILES = new Set([
  "package-lock.json", "yarn.lock", "pnpm-lock.yaml", "poetry.lock", "cargo.lock",
]);

const EXT_LABELS: Record<string, string> = {
  py: "Python", ts: "TypeScript", tsx: "TSX", js: "JavaScript", jsx: "JSX",
  java: "Java", go: "Go", rs: "Rust", c: "C", cpp: "C++", cs: "C#",
  php: "PHP", rb: "Ruby", kt: "Kotlin", swift: "Swift", sql: "SQL",
  sh: "Shell", json: "JSON", yaml: "YAML", yml: "YAML", html: "HTML",
  css: "CSS", md: "Markdown",
};

function detectLanguageLabel(filename: string): string {
  const ext = filename.split(".").pop()?.toLowerCase() ?? "";
  return EXT_LABELS[ext] || "Code";
}

function isSupportedClientCodePath(fullPath: string): boolean {
  const clean = fullPath.replace(/\\/g, "/");
  const segments = clean.split("/").filter(Boolean);
  if (segments.length === 0) return false;
  for (let i = 0; i < segments.length - 1; i += 1) {
    if (SKIP_FOLDER_SEGMENTS.has(segments[i].toLowerCase())) return false;
  }
  const base = segments[segments.length - 1].toLowerCase();
  if (SKIP_LOCKFILES.has(base) || base.endsWith(".min.js") || base.endsWith(".min.css")) {
    return false;
  }
  if (base === "dockerfile" || base === "makefile" || base === "requirements.txt") return true;
  const ext = base.includes(".") ? base.split(".").pop() || "" : "";
  return SUPPORTED_CODE_EXTS.has(ext);
}

const PLACEHOLDER_PATCH_SNIPPETS = [
  "complete fixed code here",
  "complete corrected code",
  "fixed code here",
  "put fixed code here",
  "your fixed code here",
  "<complete",
  "កូដពេញលេញ",
];

function isPlaceholderPatch(text: string): boolean {
  const cleaned = text.trim();
  if (!cleaned) return true;
  const lower = cleaned.toLowerCase();
  if (lower === "..." || lower === "none" || lower === "n/a") return true;
  return cleaned.length < 140 && PLACEHOLDER_PATCH_SNIPPETS.some((s) => lower.includes(s));
}

function stripTrailingJsonBlock(md: string): string {
  const idx = md.lastIndexOf("```json");
  return idx !== -1 ? md.slice(0, idx).trim() : md.trim();
}

function extractFallbackCodeBlock(md: string): string {
  const clean = stripTrailingJsonBlock(md);
  const regex = /```([a-zA-Z0-9_+-]*)\n([\s\S]*?)```/g;
  let last = "";
  let match: RegExpExecArray | null;
  while ((match = regex.exec(clean)) !== null) {
    const lang = (match[1] || "").toLowerCase();
    const body = match[2].trim();
    if (lang !== "json" && body && !isPlaceholderPatch(body)) {
      last = body;
    }
  }
  if (last) return last;

  // Fallback for small models truncated before closing the trailing code fence
  const unclosed = clean.match(/```([a-zA-Z0-9_+-]*)\n([\s\S]+)$/);
  if (unclosed) {
    const lang = (unclosed[1] || "").toLowerCase();
    const body = unclosed[2].replace(/`+\s*$/, "").trim();
    if (lang !== "json" && body && !isPlaceholderPatch(body)) {
      return body;
    }
  }
  return "";
}

function stripDuplicateFixedCodeSection(md: string, fixedCode: string): string {
  const clean = stripTrailingJsonBlock(md);
  if (!fixedCode.trim()) return clean;
  const headingMatch = clean.match(
    /\n+#{1,3}\s*(?:Fixed Code|Suggested Fix|Improved Code|Corrected Code|កូដដែលបានកែតម្រូវ)[\s\S]*$/i,
  );
  if (headingMatch && headingMatch.index !== undefined) {
    return clean.slice(0, headingMatch.index).trim();
  }
  return clean;
}

function severityMeta(sev: FindingSeverity | string, isKm: boolean) {
  switch (sev) {
    case "critical":
      return {
        label: isKm ? "ធ្ងន់ធ្ងរខ្លាំង" : "Critical",
        border: "border-l-rose-500",
        badge: "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20",
        dot: "bg-rose-500",
      };
    case "high":
      return {
        label: isKm ? "ខ្ពស់" : "High",
        border: "border-l-orange-500",
        badge: "bg-orange-500/10 text-orange-600 dark:text-orange-400 border-orange-500/20",
        dot: "bg-orange-500",
      };
    case "medium":
      return {
        label: isKm ? "មធ្យម" : "Medium",
        border: "border-l-amber-500",
        badge: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20",
        dot: "bg-amber-500",
      };
    case "low":
      return {
        label: isKm ? "ទាប" : "Low",
        border: "border-l-sky-500",
        badge: "bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/20",
        dot: "bg-sky-500",
      };
    default:
      return {
        label: isKm ? "ព័ត៌មាន" : "Info",
        border: "border-l-zinc-400",
        badge: "bg-[var(--bg-hover)] text-[var(--text-secondary)] border-[var(--border-subtle)]",
        dot: "bg-zinc-400",
      };
  }
}

function scoreColorClasses(score: number) {
  if (score >= 80) return { stroke: "stroke-emerald-500", text: "text-emerald-600 dark:text-emerald-400" };
  if (score >= 50) return { stroke: "stroke-amber-500", text: "text-amber-600 dark:text-amber-400" };
  return { stroke: "stroke-rose-500", text: "text-rose-600 dark:text-rose-400" };
}

function verdictPill(verdict: string, isKm: boolean): { label: string; className: string } {
  if (verdict === "approve") {
    return {
      label: isKm ? "ល្អប្រសើរ" : "Looks Good",
      className: "border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
    };
  }
  if (verdict === "request_changes") {
    return {
      label: isKm ? "ត្រូវកែតម្រូវ" : "Changes Needed",
      className: "border-rose-500/25 bg-rose-500/10 text-rose-600 dark:text-rose-400",
    };
  }
  return {
    label: isKm ? "មានការណែនាំ" : "Suggestions",
    className: "border-amber-500/25 bg-amber-500/10 text-amber-600 dark:text-amber-400",
  };
}

function ScoreRing({ score }: { score: number }) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const radius = 22;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;
  const colors = scoreColorClasses(clamped);

  return (
    <div className="relative flex h-14 w-14 shrink-0 items-center justify-center">
      <svg className="-rotate-90 h-14 w-14" viewBox="0 0 54 54" aria-hidden="true">
        <circle
          cx="27"
          cy="27"
          r={radius}
          fill="none"
          strokeWidth="4.5"
          className="stroke-[var(--border-subtle)]"
        />
        <circle
          cx="27"
          cy="27"
          r={radius}
          fill="none"
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className={`${colors.stroke} transition-all duration-500`}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className={`font-mono text-sm font-bold leading-none ${colors.text}`}>{clamped}</span>
        <span className="mt-0.5 text-[9px] text-[var(--text-muted)]">/100</span>
      </div>
    </div>
  );
}

type OutputTab = "issues" | "review" | "fixed";

export function CodeReviewerWorkspace({
  embedded = false,
  onReviewCreated,
}: CodeReviewerWorkspaceProps) {
  const { theme, toggleTheme, language, setLanguage } = useAppSettings();
  const isKm = language === "km";

  // Backend capabilities & saved history
  const [capabilities, setCapabilities] = useState<AgentCapabilities | null>(null);
  const [reviews, setReviews] = useState<CodeReviewRecord[]>([]);
  const [codeDocs, setCodeDocs] = useState<DocumentItem[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [deletingDocId, setDeletingDocId] = useState<number | null>(null);

  // Clean popovers (keeps workspace calm & uncluttered)
  const [samplesOpen, setSamplesOpen] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);

  // Multi-file workspace state
  const [workspaceFiles, setWorkspaceFiles] = useState<WorkspaceCodeFile[]>([
    {
      id: "sample-initial",
      filename: SAMPLE_PRESETS[0].filename,
      content: SAMPLE_PRESETS[0].code,
      language: "python",
      selected: true,
    },
  ]);
  const [activeFileId, setActiveFileId] = useState<string>("sample-initial");
  const [sourceBadge, setSourceBadge] = useState<string | null>(null);

  // GitHub import bar state
  const [githubPanelOpen, setGithubPanelOpen] = useState(false);
  const [githubUrl, setGithubUrl] = useState("");
  const [githubBranch, setGithubBranch] = useState("");
  const [fetchingGithub, setFetchingGithub] = useState(false);
  const [githubError, setGithubError] = useState<string | null>(null);

  // Review config
  const [note, setNote] = useState("");
  const [selectedModel, setSelectedModel] = useState("");
  const [focus, setFocus] = useState<string[]>(["bugs", "security", "performance", "guidelines"]);
  const [strictness, setStrictness] = useState<ReviewStrictness>("balanced");
  const [includeRag, setIncludeRag] = useState(true);
  const [highlightedLine, setHighlightedLine] = useState<number | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  // Review output state
  const [activeReview, setActiveReview] = useState<CodeReviewRecord | null>(null);
  const [streaming, setStreaming] = useState(false);
  const [streamMarkdown, setStreamMarkdown] = useState("");
  const [liveSteps, setLiveSteps] = useState<AgentStepEvent[]>([]);
  const [liveSources, setLiveSources] = useState<SourceItem[]>([]);
  const [outputTab, setOutputTab] = useState<OutputTab>("issues");
  const [severityFilter, setSeverityFilter] = useState<string>("all");
  const [compareMode, setCompareMode] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoBanner, setInfoBanner] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [applied, setApplied] = useState(false);
  const [exportingPdfId, setExportingPdfId] = useState<number | null>(null);
  const [indexingCode, setIndexingCode] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const fileLoadRef = useRef<HTMLInputElement | null>(null);
  const folderLoadRef = useRef<HTMLInputElement | null>(null);
  const ragUploadRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const highlightLayerRef = useRef<HTMLDivElement | null>(null);
  const gutterRef = useRef<HTMLDivElement | null>(null);
  const samplesRef = useRef<HTMLDivElement | null>(null);
  const optionsRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (folderLoadRef.current) {
      folderLoadRef.current.setAttribute("webkitdirectory", "");
      folderLoadRef.current.setAttribute("directory", "");
    }
  }, []);

  // Close popovers on outside click
  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (samplesRef.current && !samplesRef.current.contains(e.target as Node)) {
        setSamplesOpen(false);
      }
      if (optionsRef.current && !optionsRef.current.contains(e.target as Node)) {
        setOptionsOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const loadData = useCallback(async () => {
    try {
      const [caps, history, docs] = await Promise.all([
        codeReviewerApi.capabilities(),
        codeReviewerApi.listReviews(30),
        codeReviewerApi.listCodebaseDocuments(),
      ]);
      setCapabilities(caps);
      setReviews(history);
      setCodeDocs(docs);
      setSelectedModel((prev) => prev || caps.default_model || "");
    } catch {
      // keep UI clean
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const activeFile = useMemo(
    () => workspaceFiles.find((f) => f.id === activeFileId) ?? workspaceFiles[0],
    [workspaceFiles, activeFileId],
  );

  const filename = activeFile?.filename ?? "snippet.py";
  const code = activeFile?.content ?? "";

  const selectedFiles = useMemo(
    () => workspaceFiles.filter((f) => f.selected && f.content.trim().length > 0),
    [workspaceFiles],
  );

  const updateActiveFile = (patch: Partial<WorkspaceCodeFile>) => {
    setWorkspaceFiles((prev) => {
      if (prev.length === 0) {
        const created: WorkspaceCodeFile = {
          id: "editor-1",
          filename: patch.filename ?? "snippet.py",
          content: patch.content ?? "",
          language: patch.language ?? "python",
          selected: true,
        };
        setActiveFileId(created.id);
        return [created];
      }
      return prev.map((f) => (f.id === (activeFile?.id ?? prev[0].id) ? { ...f, ...patch } : f));
    });
  };

  const modelItems = useMemo<ModelItem[]>(() => {
    const items: ModelItem[] = [];
    const seen = new Set<string>();
    const claudeModel = capabilities?.providers.anthropic.default_model;
    if (capabilities?.providers.anthropic.configured && claudeModel) {
      seen.add(claudeModel);
      items.push({
        model_id: claudeModel,
        label: claudeModel,
        description_en: "Anthropic Claude API",
        description_km: "Anthropic Claude API",
        installed: true,
        is_curated: true,
      });
    }
    const installed = capabilities?.providers.ollama.installed_models ?? [];
    for (const m of installed) {
      if (seen.has(m)) continue;
      seen.add(m);
      items.push({
        model_id: m,
        label: m,
        description_en: "Local Ollama model",
        description_km: "ម៉ូដែល Ollama ក្នុងម៉ាស៊ីន",
        installed: true,
        is_curated: true,
      });
    }
    return items;
  }, [capabilities]);

  const ollamaReachable = Boolean(
    capabilities?.providers.ollama.available || capabilities?.providers.anthropic.configured,
  );

  const lineCount = useMemo(() => Math.max(1, code.split("\n").length), [code]);
  const languageLabel = useMemo(() => detectLanguageLabel(filename), [filename]);

  const toggleFocus = (id: string) => {
    setFocus((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((item) => item !== id) : prev;
      }
      return [...prev, id];
    });
  };

  const ingestLocalCodeFiles = async (
    entries: { file: File; relPath: string }[],
    originLabel: string | null,
  ) => {
    const loaded: WorkspaceCodeFile[] = [];
    let skipped = 0;

    for (const { file, relPath } of entries) {
      if (loaded.length >= 25) {
        skipped += 1;
        continue;
      }
      if (!isSupportedClientCodePath(relPath) || file.size === 0 || file.size > 200_000) {
        skipped += 1;
        continue;
      }
      try {
        const text = await file.text();
        if (!text.trim() || text.includes("\u0000")) {
          skipped += 1;
          continue;
        }
        loaded.push({
          id: `${relPath}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          filename: relPath,
          content: text,
          language: detectLanguageLabel(relPath).toLowerCase(),
          selected: loaded.length < 15,
        });
      } catch {
        skipped += 1;
      }
    }

    if (loaded.length === 0) {
      setError(
        isKm
          ? "រកមិនឃើញឯកសារកូដដែលគាំទ្រនៅក្នុងថត ឬឯកសារដែលបានជ្រើសរើសទេ។"
          : "No supported plain-text source code files were found in your selection.",
      );
      return;
    }

    setWorkspaceFiles(loaded);
    setActiveFileId(loaded[0].id);
    setSourceBadge(originLabel);
    setHighlightedLine(null);
    setError(null);
    setGithubError(null);
    setInfoBanner(
      skipped > 0
        ? isKm
          ? `បានផ្ទុក ${loaded.length} ឯកសារ (រំលង ${skipped} ឯកសារមិនពាក់ព័ន្ធ)`
          : `Loaded ${loaded.length} file${loaded.length === 1 ? "" : "s"} (${skipped} skipped)`
        : isKm
          ? `បានផ្ទុក ${loaded.length} ឯកសាររួចរាល់`
          : `Loaded ${loaded.length} file${loaded.length === 1 ? "" : "s"}`,
    );
  };

  const handleLoadFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    try {
      const entries = Array.from(fileList).map((file) => ({ file, relPath: file.name }));
      await ingestLocalCodeFiles(entries, entries.length > 1 ? `${entries.length} files` : null);
    } finally {
      if (fileLoadRef.current) fileLoadRef.current.value = "";
    }
  };

  const handleLoadFolder = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    try {
      const files = Array.from(fileList);
      const firstFolder = folderFromRelativePath(files[0]).split("/")[0] || "Folder";
      const entries = files.map((file) => {
        const rel =
          (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
        return { file, relPath: rel };
      });
      await ingestLocalCodeFiles(entries, firstFolder);
    } finally {
      if (folderLoadRef.current) folderLoadRef.current.value = "";
    }
  };

  const handleEditorDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const { entries, includedFolder } = await extractDropEntries(e.dataTransfer);
    if (entries.length === 0) return;
    const mapped = entries.map((entry) => ({
      file: entry.file,
      relPath: entry.folderName ? `${entry.folderName}/${entry.file.name}` : entry.file.name,
    }));
    const badge = includedFolder
      ? entries[0]?.folderName?.split("/")[0] || "Folder"
      : mapped.length > 1
        ? `${mapped.length} files`
        : null;
    await ingestLocalCodeFiles(mapped, badge);
  };

  const handleFetchGithub = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = githubUrl.trim();
    if (!trimmed || fetchingGithub) return;

    setFetchingGithub(true);
    setGithubError(null);
    setInfoBanner(null);
    try {
      const result = await codeReviewerApi.fetchGitHub({
        url: trimmed,
        branch: githubBranch.trim() || undefined,
        max_files: 15,
      });
      const loaded: WorkspaceCodeFile[] = result.files.map((f, idx) => ({
        id: `gh-${idx}-${Date.now()}`,
        filename: f.filename,
        content: f.content,
        language: f.language,
        selected: idx < 15,
      }));
      setWorkspaceFiles(loaded);
      setActiveFileId(loaded[0].id);
      setSourceBadge(`${result.repo}@${result.branch}`);
      setGithubPanelOpen(false);
      setHighlightedLine(null);
      setInfoBanner(
        isKm
          ? `បានទាញយក ${loaded.length} ឯកសារពី ${result.repo} (${result.branch})`
          : `Imported ${loaded.length} file${loaded.length === 1 ? "" : "s"} from ${result.repo}@${result.branch}`,
      );
    } catch (err) {
      setGithubError(
        err instanceof Error
          ? err.message
          : isKm
            ? "មិនអាចទាញយកកូដពី GitHub បានទេ។"
            : "Could not fetch code from GitHub.",
      );
    } finally {
      setFetchingGithub(false);
    }
  };

  const handleEditorScroll = () => {
    if (!textareaRef.current) return;
    if (gutterRef.current) {
      gutterRef.current.scrollTop = textareaRef.current.scrollTop;
    }
    if (highlightLayerRef.current) {
      highlightLayerRef.current.scrollTop = textareaRef.current.scrollTop;
      highlightLayerRef.current.scrollLeft = textareaRef.current.scrollLeft;
    }
  };

  const handleEditorKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      if (!streaming) void handleReview();
      return;
    }
    if (e.key === "Tab") {
      e.preventDefault();
      const el = e.currentTarget;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const next = `${code.slice(0, start)}  ${code.slice(end)}`;
      updateActiveFile({ content: next });
      requestAnimationFrame(() => {
        el.selectionStart = el.selectionEnd = start + 2;
      });
    }
  };

  const handleJumpToLine = (line: number | null, targetFilename?: string) => {
    if (targetFilename) {
      const matched = workspaceFiles.find(
        (f) => f.filename === targetFilename || f.filename.endsWith(`/${targetFilename}`),
      );
      if (matched && matched.id !== activeFile?.id) {
        setActiveFileId(matched.id);
      }
    }
    if (!line || line < 1) return;
    setHighlightedLine(line);
    requestAnimationFrame(() => {
      if (!textareaRef.current) return;
      const targetTop = Math.max(0, (line - 4) * 24);
      textareaRef.current.scrollTo({ top: targetTop, behavior: "smooth" });
      if (gutterRef.current) {
        gutterRef.current.scrollTo({ top: targetTop, behavior: "smooth" });
      }
      if (highlightLayerRef.current) {
        highlightLayerRef.current.scrollTo({ top: targetTop, behavior: "smooth" });
      }
      textareaRef.current.focus();
    });
  };

  const handleApplyPreset = (preset: SamplePreset) => {
    const nextFile: WorkspaceCodeFile = {
      id: `preset-${preset.id}`,
      filename: preset.filename,
      content: preset.code,
      language: detectLanguageLabel(preset.filename).toLowerCase(),
      selected: true,
    };
    setWorkspaceFiles([nextFile]);
    setActiveFileId(nextFile.id);
    setSourceBadge(null);
    setInfoBanner(null);
    setNote(isKm ? preset.noteKm : preset.noteEn);
    setHighlightedLine(null);
    setError(null);
    setSamplesOpen(false);
  };

  const handleIndexRagFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setIndexingCode(true);
    try {
      await codeReviewerApi.uploadCodebaseFiles(Array.from(fileList));
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not index files.");
    } finally {
      setIndexingCode(false);
      if (ragUploadRef.current) ragUploadRef.current.value = "";
    }
  };

  const handleDeleteCodeDoc = async (docId: number) => {
    setDeletingDocId(docId);
    try {
      await codeReviewerApi.deleteDocument(docId);
      setCodeDocs((prev) => prev.filter((d) => d.id !== docId));
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove file.");
    } finally {
      setDeletingDocId(null);
    }
  };

  const handleStop = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming(false);
  };

  const handleReview = async () => {
    const filesToReview = selectedFiles.slice(0, 15);
    if (filesToReview.length === 0) {
      setError(
        isKm
          ? "សូមបញ្ចូលកូដ ឬជ្រើសរើសឯកសារយ៉ាងតិច ១ ជាមុនសិន។"
          : "Please paste code or select at least one file to review.",
      );
      return;
    }

    setError(null);
    setActiveReview(null);
    setStreamMarkdown("");
    setLiveSteps([]);
    setLiveSources([]);
    setSeverityFilter("all");
    setOutputTab("review");
    setApplied(false);
    setHighlightedLine(null);

    const controller = new AbortController();
    abortRef.current = controller;
    setStreaming(true);

    const isMulti = filesToReview.length > 1;
    const payloadFiles: CodeFilePayload[] | undefined = isMulti
      ? filesToReview.map((f) => ({
          filename: f.filename,
          content: f.content,
          language: f.language,
        }))
      : undefined;

    try {
      await codeReviewerApi.streamReview(
        {
          code: isMulti ? undefined : filesToReview[0].content,
          filename: isMulti ? undefined : filesToReview[0].filename || "code.py",
          files: payloadFiles,
          title: sourceBadge ? `Review: ${sourceBadge}` : undefined,
          instructions: note.trim(),
          focus,
          strictness,
          language,
          provider: selectedModel.toLowerCase().startsWith("claude") ? "anthropic" : "auto",
          model: selectedModel || undefined,
          include_rag: includeRag,
          include_static_analysis: true,
          save_to_conversation: true,
        },
        {
          onStep: (step) =>
            setLiveSteps((prev) => {
              const filtered = prev.filter((s) => s.step !== step.step);
              return [...filtered, step];
            }),
          onMeta: (meta) => setLiveSources(meta.sources || []),
          onToken: (token) => setStreamMarkdown((prev) => prev + token),
          onDone: (review) => {
            setActiveReview(review);
            setStreamMarkdown(review.review_markdown);
            setLiveSources(review.sources || []);
            if (review.trace?.length) setLiveSteps(review.trace);
            setReviews((prev) => [review, ...prev.filter((r) => r.id !== review.id)]);
            setOutputTab(review.findings.length > 0 ? "issues" : "review");
            onReviewCreated?.();
          },
          onError: (detail) => setError(detail),
        },
        controller.signal,
      );
    } catch (err) {
      if ((err as Error)?.name !== "AbortError") {
        setError(err instanceof Error ? err.message : "Could not complete code review.");
      }
    } finally {
      abortRef.current = null;
      setStreaming(false);
    }
  };

  const handleExportPdf = async (review: CodeReviewRecord, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (exportingPdfId !== null) return;
    setExportingPdfId(review.id);
    setError(null);
    try {
      const safeTitle = (review.title || `review-${review.id}`)
        .replace(/[^a-zA-Z0-9_-]+/g, "_")
        .slice(0, 50);
      await codeReviewerApi.downloadReviewPdf(
        review.id,
        `code-review-${review.id}-${safeTitle}.pdf`,
        review,
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isKm
            ? "មិនអាចទាញយករបាយការណ៍ PDF បានទេ។"
            : "Could not download PDF report.",
      );
    } finally {
      setExportingPdfId(null);
    }
  };

  const handleSelectReview = (review: CodeReviewRecord) => {
    setActiveReview(review);
    setStreamMarkdown(review.review_markdown);
    setLiveSources(review.sources || []);
    setLiveSteps(review.trace || []);
    setSeverityFilter("all");
    setOutputTab(review.findings.length > 0 ? "issues" : "review");
    setError(null);
    setDrawerOpen(false);
  };

  const handleDeleteReview = async (id: number, e: React.MouseEvent) => {
    e.stopPropagation();
    await codeReviewerApi.deleteReview(id);
    setReviews((prev) => prev.filter((r) => r.id !== id));
    if (activeReview?.id === id) {
      setActiveReview(null);
      setStreamMarkdown("");
      setLiveSources([]);
      setLiveSteps([]);
    }
  };

  const fixedCode = useMemo(() => {
    const patched = activeReview?.patched_code?.trim() || "";
    if (patched && !isPlaceholderPatch(patched)) return patched;
    const rawMd = activeReview ? activeReview.review_markdown : !streaming ? streamMarkdown : "";
    if (rawMd) return extractFallbackCodeBlock(rawMd);
    return "";
  }, [activeReview, streaming, streamMarkdown]);

  const cleanReviewMarkdown = useMemo(() => {
    const raw = activeReview ? activeReview.review_markdown : streamMarkdown;
    if (!raw) return "";
    return fixedCode
      ? stripDuplicateFixedCodeSection(raw, fixedCode)
      : stripTrailingJsonBlock(raw);
  }, [activeReview, streamMarkdown, fixedCode]);

  const findings: ReviewFinding[] = activeReview?.findings ?? [];
  const sources: SourceItem[] = activeReview ? activeReview.sources : liveSources;

  const severityCounts = useMemo(() => {
    const counts = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
    for (const f of findings) {
      if (f.severity in counts) {
        counts[f.severity as keyof typeof counts] += 1;
      }
    }
    return counts;
  }, [findings]);

  const filteredFindings = useMemo(() => {
    if (severityFilter === "all") return findings;
    return findings.filter((f) => f.severity === severityFilter);
  }, [findings, severityFilter]);

  const handleCopyFixed = async () => {
    if (!fixedCode) return;
    await navigator.clipboard.writeText(fixedCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleApplyFixed = () => {
    if (!fixedCode) return;
    updateActiveFile({ content: fixedCode });
    setApplied(true);
    setTimeout(() => setApplied(false), 2000);
  };

  const handleDownloadFixed = () => {
    if (!fixedCode) return;
    const blob = new Blob([fixedCode], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const base = filename.split("/").pop() || "code.txt";
    a.download = `fixed_${base}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const ragPdfCount = capabilities?.rag.indexed_pdf_docs ?? 0;
  const ragCodeCount = capabilities?.rag.indexed_code_files ?? 0;
  const ragTotal = ragPdfCount + ragCodeCount;

  return (
    <div
      className={`flex w-full flex-col bg-[var(--bg-main)] text-[var(--text-primary)] ${
        embedded ? "min-h-0 flex-1 overflow-hidden" : "h-screen"
      }`}
    >
      {/* Standalone header ONLY when visited directly at /code-reviewer (no duplicate header when embedded!) */}
      {!embedded && (
        <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-main)] px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{isKm ? "ជជែក" : "Chat"}</span>
            </Link>
            <span className="h-4 w-px bg-[var(--border-subtle)]" />
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[var(--accent-bg)] text-[var(--accent-fg)]">
                <Code2 className="h-3.5 w-3.5" />
              </span>
              <span className="text-sm font-semibold tracking-tight">
                {isKm ? "ត្រួតពិនិត្យកូដ" : "Code Reviewer"}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5 text-[11px] font-medium">
              <button
                type="button"
                onClick={() => setLanguage("en")}
                className={`rounded-lg px-2 py-1 transition ${
                  language === "en"
                    ? "bg-[var(--accent-bg)] text-[var(--accent-fg)]"
                    : "text-[var(--text-secondary)]"
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLanguage("km")}
                className={`rounded-lg px-2 py-1 transition ${
                  language === "km"
                    ? "bg-[var(--accent-bg)] text-[var(--accent-fg)]"
                    : "text-[var(--text-secondary)]"
                }`}
              >
                ខ្មែរ
              </button>
            </div>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
            >
              {theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>
          </div>
        </header>
      )}

      {/* Calm, Spacious 2-Column Workspace */}
      <main className="mx-auto grid min-h-0 w-full max-w-[1440px] flex-1 grid-cols-1 gap-4 p-4 lg:grid-cols-12">
        {/* LEFT (6 cols): Minimal Code Editor */}
        <section
          onDragOver={(e) => {
            e.preventDefault();
            setIsDraggingFile(true);
          }}
          onDragLeave={() => setIsDraggingFile(false)}
          onDrop={(e) => void handleEditorDrop(e)}
          className={`relative flex min-h-0 flex-col rounded-2xl border bg-[var(--bg-surface)] transition lg:col-span-6 ${
            isDraggingFile
              ? "border-violet-500 ring-2 ring-violet-500/20"
              : "border-[var(--border-subtle)]"
          }`}
        >
          {/* Drag-drop overlay */}
          {isDraggingFile && (
            <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center rounded-2xl bg-[var(--bg-surface)]/92 backdrop-blur-xs">
              <FolderUp className="h-7 w-7 text-[var(--text-primary)]" />
              <p className="mt-2.5 text-sm font-medium text-[var(--text-primary)]">
                {isKm ? "ទម្លាក់ឯកសារ ឬថតកូដនៅទីនេះ" : "Drop code files or a folder here"}
              </p>
            </div>
          )}

          {/* Clean Single Top Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-2.5">
            <div className="flex min-w-0 items-center gap-2">
              <FileCode2 className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
              <input
                type="text"
                value={filename}
                onChange={(e) => updateActiveFile({ filename: e.target.value })}
                aria-label="Filename"
                placeholder="filename.py"
                className="w-32 rounded bg-transparent px-1 py-0.5 font-mono text-xs font-medium text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:bg-[var(--bg-main)] sm:w-40"
              />
              <span className="hidden text-[11px] text-[var(--text-muted)] sm:inline">
                {languageLabel} · {lineCount} {isKm ? "បន្ទាត់" : "lines"}
              </span>
            </div>

            <div className="flex items-center gap-0.5 text-xs">
              <input
                ref={fileLoadRef}
                type="file"
                multiple
                className="hidden"
                onChange={(e) => void handleLoadFiles(e.target.files)}
              />
              <input
                ref={folderLoadRef}
                type="file"
                multiple
                className="hidden"
                onChange={(e) => void handleLoadFolder(e.target.files)}
              />

              <button
                type="button"
                onClick={() => fileLoadRef.current?.click()}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-medium text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>{isKm ? "ឯកសារ" : "File"}</span>
              </button>

              <button
                type="button"
                onClick={() => folderLoadRef.current?.click()}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-medium text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                <FolderUp className="h-3.5 w-3.5" />
                <span>{isKm ? "ថត" : "Folder"}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setGithubPanelOpen((prev) => !prev);
                  setGithubError(null);
                }}
                aria-expanded={githubPanelOpen}
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 font-medium transition ${
                  githubPanelOpen
                    ? "bg-[var(--bg-hover)] text-[var(--text-primary)]"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                }`}
              >
                <GitBranch className="h-3.5 w-3.5" />
                <span>GitHub</span>
              </button>

              {/* Compact Samples Dropdown */}
              <div ref={samplesRef} className="relative">
                <button
                  type="button"
                  onClick={() => setSamplesOpen((o) => !o)}
                  className="inline-flex items-center gap-0.5 rounded-lg px-2 py-1 font-medium text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                >
                  <span>{isKm ? "គំរូ" : "Samples"}</span>
                  <ChevronDown className="h-3 w-3 opacity-70" />
                </button>
                {samplesOpen && (
                  <div className="absolute top-full right-0 z-30 mt-1.5 w-52 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 shadow-lg">
                    {SAMPLE_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleApplyPreset(preset)}
                        className="flex w-full flex-col rounded-lg px-2.5 py-2 text-left transition hover:bg-[var(--bg-hover)]"
                      >
                        <span className="text-xs font-medium text-[var(--text-primary)]">
                          {isKm ? preset.labelKm : preset.labelEn}
                        </span>
                        <span className="font-mono text-[10px] text-[var(--text-muted)]">
                          {preset.filename}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {(code.trim() || workspaceFiles.length > 1) && (
                <button
                  type="button"
                  onClick={() => {
                    const fresh: WorkspaceCodeFile = {
                      id: `editor-${Date.now()}`,
                      filename: "snippet.py",
                      content: "",
                      language: "python",
                      selected: true,
                    };
                    setWorkspaceFiles([fresh]);
                    setActiveFileId(fresh.id);
                    setSourceBadge(null);
                    setInfoBanner(null);
                    setHighlightedLine(null);
                  }}
                  className="rounded-lg px-2 py-1 text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                >
                  {isKm ? "សម្អាត" : "Clear"}
                </button>
              )}
            </div>
          </div>

          {/* Collapsible GitHub Import Bar (only when toggled) */}
          {githubPanelOpen && (
            <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-main)]/70 px-4 py-2.5">
              <form
                onSubmit={(e) => void handleFetchGithub(e)}
                className="flex flex-wrap items-center gap-2 text-xs"
              >
                <input
                  type="text"
                  value={githubUrl}
                  onChange={(e) => {
                    setGithubUrl(e.target.value);
                    if (githubError) setGithubError(null);
                  }}
                  placeholder="https://github.com/owner/repo"
                  className="min-w-[200px] flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--border-strong)]"
                />
                <input
                  type="text"
                  value={githubBranch}
                  onChange={(e) => setGithubBranch(e.target.value)}
                  placeholder={isKm ? "សាខា (ជម្រើស)" : "branch"}
                  className="w-24 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--border-strong)]"
                />
                <button
                  type="submit"
                  disabled={!githubUrl.trim() || fetchingGithub}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-bg)] px-3.5 py-1.5 text-xs font-medium text-[var(--accent-fg)] transition hover:opacity-90 disabled:opacity-40"
                >
                  {fetchingGithub ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5" />
                  )}
                  <span>{isKm ? "ទាញកូដ" : "Fetch"}</span>
                </button>
              </form>
              {githubError && (
                <div className="mt-2 flex items-center gap-1.5 text-[11px] text-rose-600 dark:text-rose-400">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>{githubError}</span>
                </div>
              )}
            </div>
          )}

          {/* Multi-File Strip (only when >1 file loaded from Folder or GitHub) */}
          {workspaceFiles.length > 1 && (
            <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-main)]/50 px-4 py-2 text-[11px]">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="truncate font-medium text-[var(--text-secondary)]">
                  {sourceBadge ? `${sourceBadge} · ` : ""}
                  {selectedFiles.length}/{workspaceFiles.length}{" "}
                  {isKm ? "បានជ្រើស" : "selected"}
                </span>
                <div className="flex items-center gap-1.5 text-[var(--text-muted)]">
                  <button
                    type="button"
                    onClick={() =>
                      setWorkspaceFiles((prev) =>
                        prev.map((f, idx) => ({ ...f, selected: idx < 15 })),
                      )
                    }
                    className="hover:text-[var(--text-primary)]"
                  >
                    {isKm ? "ទាំងអស់" : "All"}
                  </button>
                  <span>·</span>
                  <button
                    type="button"
                    onClick={() =>
                      setWorkspaceFiles((prev) => prev.map((f) => ({ ...f, selected: false })))
                    }
                    className="hover:text-[var(--text-primary)]"
                  >
                    {isKm ? "មិនជ្រើស" : "None"}
                  </button>
                </div>
              </div>
              <div className="flex max-h-18 flex-wrap gap-1 overflow-y-auto">
                {workspaceFiles.map((wf) => {
                  const isCurrent = wf.id === activeFile?.id;
                  return (
                    <div
                      key={wf.id}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-0.5 font-mono text-[11px] transition ${
                        isCurrent
                          ? "border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
                          : "border-[var(--border-subtle)] bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-surface)]"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={wf.selected}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setWorkspaceFiles((prev) =>
                            prev.map((item) =>
                              item.id === wf.id ? { ...item, selected: checked } : item,
                            ),
                          );
                        }}
                        className="h-3 w-3 accent-violet-600"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setActiveFileId(wf.id);
                          setHighlightedLine(null);
                        }}
                        className="max-w-40 truncate text-left"
                        title={wf.filename}
                      >
                        {wf.filename}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Subtle status notice after Folder/GitHub load */}
          {infoBanner && (
            <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-main)]/60 px-4 py-1.5 text-[11px] text-emerald-600 dark:text-emerald-400">
              <span className="truncate">{infoBanner}</span>
              <button
                type="button"
                onClick={() => setInfoBanner(null)}
                className="rounded p-0.5 opacity-70 hover:opacity-100"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          )}

          {/* Generous Scroll-Synced Syntax-Colored Code Canvas */}
          <div className="flex min-h-0 flex-1 overflow-hidden bg-[var(--code-bg)]">
            <div
              ref={gutterRef}
              aria-hidden="true"
              className="w-11 shrink-0 select-none overflow-hidden border-r border-[var(--border-subtle)] bg-[var(--code-header)]/50 py-4 pr-2.5 text-right font-mono text-xs leading-6 text-[var(--text-muted)]"
            >
              {Array.from({ length: lineCount }, (_, i) => {
                const ln = i + 1;
                const isHl = highlightedLine === ln;
                return (
                  <div
                    key={ln}
                    className={isHl ? "font-bold text-violet-500" : ""}
                  >
                    {ln}
                  </div>
                );
              })}
            </div>
            <div className="relative min-h-[300px] flex-1 overflow-hidden">
              <div
                ref={highlightLayerRef}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 overflow-hidden p-4"
              >
                {code ? (
                  <SyntaxHighlightedCode
                    code={code}
                    language={activeFile?.language}
                    highlightedLine={highlightedLine}
                    className="!text-[13px] !leading-6"
                  />
                ) : null}
              </div>
              <textarea
                ref={textareaRef}
                value={code}
                wrap="off"
                onChange={(e) => {
                  updateActiveFile({ content: e.target.value });
                  if (highlightedLine !== null) setHighlightedLine(null);
                }}
                onScroll={handleEditorScroll}
                onKeyDown={handleEditorKeyDown}
                spellCheck={false}
                placeholder={
                  isKm
                    ? "បិទភ្ជាប់កូដ ទាញទម្លាក់ថតកូដ ឬនាំចូលពី GitHub..."
                    : "Paste code, drop a folder, or import from GitHub..."
                }
                className="relative z-10 h-full min-h-[300px] w-full resize-none overflow-auto whitespace-pre bg-transparent p-4 font-mono text-[13px] leading-6 text-transparent caret-[var(--text-primary)] outline-none selection:bg-violet-500/25 placeholder:text-[var(--text-muted)]"
              />
            </div>
          </div>

          {/* Clean Single Bottom Action Bar (Options Popover + Note + Model + Review) */}
          <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)] p-3">
            {/* Compact Review Options Popover */}
            <div ref={optionsRef} className="relative">
              <button
                type="button"
                onClick={() => setOptionsOpen((o) => !o)}
                title={isKm ? "ការកំណត់ត្រួតពិនិត្យ" : "Review options"}
                className={`inline-flex h-8 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium transition ${
                  optionsOpen
                    ? "border-[var(--border-strong)] bg-[var(--bg-hover)] text-[var(--text-primary)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-main)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">
                  {isKm ? "ជម្រើស" : "Options"}
                </span>
              </button>

              {optionsOpen && (
                <div className="absolute bottom-full left-0 z-30 mb-2 w-72 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 shadow-xl">
                  <div className="space-y-3 text-xs">
                    <div>
                      <div className="mb-1.5 text-[11px] font-semibold text-[var(--text-muted)]">
                        {isKm ? "ចំណុចផ្តោត" : "Focus Areas"}
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {FOCUS_OPTIONS.map((opt) => {
                          const Icon = opt.icon;
                          const active = focus.includes(opt.id);
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => toggleFocus(opt.id)}
                              className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-left font-medium transition ${
                                active
                                  ? "border-[var(--border-strong)] bg-[var(--bg-hover)] text-[var(--text-primary)]"
                                  : "border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                              }`}
                            >
                              <Icon className="h-3.5 w-3.5 shrink-0" />
                              <span>{isKm ? opt.labelKm : opt.labelEn}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <div className="mb-1.5 text-[11px] font-semibold text-[var(--text-muted)]">
                        {isKm ? "កម្រិតតឹងរ៉ឹង" : "Strictness"}
                      </div>
                      <div className="grid grid-cols-3 gap-1 rounded-xl bg-[var(--bg-main)] p-1">
                        {STRICTNESS_OPTIONS.map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setStrictness(opt.id)}
                            className={`rounded-lg py-1 text-center font-medium transition ${
                              strictness === opt.id
                                ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                                : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                            }`}
                          >
                            {isKm ? opt.labelKm : opt.labelEn}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-2.5">
                      <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                        <Database className="h-3.5 w-3.5 text-emerald-500" />
                        <span>
                          {isKm ? "ប្រើឯកសារ RAG" : "Use RAG Context"} ({ragTotal})
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setIncludeRag((prev) => !prev)}
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition ${
                          includeRag
                            ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                            : "bg-[var(--bg-hover)] text-[var(--text-muted)]"
                        }`}
                      >
                        {includeRag ? (isKm ? "បើក" : "On") : isKm ? "បិទ" : "Off"}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !streaming) void handleReview();
              }}
              placeholder={
                isKm ? "កំណត់ចំណាំ (ជម្រើស)..." : "Optional instructions..."
              }
              className="min-w-[120px] flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] px-3 py-1.5 text-xs text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--border-strong)]"
            />

            <ModelSelector
              models={modelItems}
              selectedModel={selectedModel || capabilities?.default_model || ""}
              onSelectModel={setSelectedModel}
              ollamaReachable={ollamaReachable}
              direction="up"
              align="right"
              compact
            />

            {streaming ? (
              <button
                type="button"
                onClick={handleStop}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 text-xs font-semibold text-rose-600 transition hover:bg-rose-500/20 dark:text-rose-400"
              >
                <Square className="h-3 w-3 fill-current" />
                <span>{isKm ? "បញ្ឈប់" : "Stop"}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleReview()}
                disabled={selectedFiles.length === 0}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-xl bg-[var(--accent-bg)] px-3.5 text-xs font-semibold text-[var(--accent-fg)] transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Play className="h-3 w-3 fill-current" />
                <span>
                  {selectedFiles.length > 1
                    ? isKm
                      ? `ត្រួតពិនិត្យ (${selectedFiles.length})`
                      : `Review (${selectedFiles.length})`
                    : isKm
                      ? "ត្រួតពិនិត្យ"
                      : "Review"}
                </span>
              </button>
            )}
          </div>
        </section>

        {/* RIGHT (6 cols): Clean Review Output Panel */}
        <section className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] lg:col-span-6">
          {/* Clean Single Output Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-2">
            <div className="flex items-center gap-1 rounded-xl bg-[var(--bg-main)] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setOutputTab("issues")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-medium transition ${
                  outputTab === "issues"
                    ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <span>{isKm ? "បញ្ហា" : "Issues"}</span>
                {findings.length > 0 && (
                  <span className="rounded bg-[var(--bg-hover)] px-1.5 py-0.5 font-mono text-[10px] font-semibold">
                    {findings.length}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setOutputTab("review")}
                className={`rounded-lg px-2.5 py-1 font-medium transition ${
                  outputTab === "review"
                    ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {isKm ? "ការពន្យល់" : "Review"}
              </button>

              <button
                type="button"
                onClick={() => setOutputTab("fixed")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-medium transition ${
                  outputTab === "fixed"
                    ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <span>{isKm ? "កូដកែតម្រូវ" : "Fixed Code"}</span>
                {fixedCode && <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />}
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              {streaming && (
                <span className="inline-flex items-center gap-1.5 px-2 text-xs text-[var(--text-muted)]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>{isKm ? "កំពុងវិភាគ..." : "Reviewing..."}</span>
                </span>
              )}

              {activeReview && !streaming && (
                <button
                  type="button"
                  disabled={exportingPdfId === activeReview.id}
                  onClick={() => void handleExportPdf(activeReview)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] px-2.5 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] disabled:opacity-50"
                >
                  {exportingPdfId === activeReview.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <FileDown className="h-3.5 w-3.5" />
                  )}
                  <span>{isKm ? "PDF" : "PDF Report"}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] px-2.5 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
              >
                <History className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{isKm ? "ប្រវត្តិ" : "History"}</span>
                {reviews.length > 0 && (
                  <span className="font-mono text-[10px] text-[var(--text-muted)]">
                    {reviews.length}
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* Scrollable Review Body */}
          <div className="min-h-0 flex-1 overflow-y-auto p-5">
            {error && (
              <div className="mb-4 flex items-start gap-2 rounded-xl border border-rose-500/25 bg-rose-500/8 p-3 text-xs text-rose-600 dark:text-rose-400">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span className="flex-1">{error}</span>
                <button
                  type="button"
                  onClick={() => setError(null)}
                  className="rounded p-0.5 opacity-70 hover:opacity-100"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Subtle Streaming Step Pills */}
            {liveSteps.length > 0 && streaming && (
              <div className="mb-4 flex flex-wrap gap-1.5">
                {liveSteps.map((st, idx) => (
                  <div
                    key={`${st.step}-${idx}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-main)] px-2.5 py-1 text-[11px] text-[var(--text-secondary)]"
                  >
                    {st.status === "done" ? (
                      <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                    ) : (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    )}
                    <span>{st.summary}</span>
                  </div>
                ))}
              </div>
            )}

            {/* Minimal Serene Empty State */}
            {!cleanReviewMarkdown && !fixedCode && !streaming && !activeReview ? (
              <div className="flex h-full flex-col items-center justify-center py-16 text-center">
                <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-main)] text-[var(--text-secondary)]">
                  <Sparkles className="h-5 w-5" />
                </div>
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  {isKm ? "រួចរាល់សម្រាប់ត្រួតពិនិត្យកូដ" : "Ready to review"}
                </p>
                <p className="mt-1 max-w-xs text-xs leading-relaxed text-[var(--text-muted)]">
                  {isKm
                    ? "បិទភ្ជាប់កូដ ផ្ទុកថត ឬនាំចូលពី GitHub ខាងឆ្វេង រួចចុច ត្រួតពិនិត្យ។"
                    : "Paste code, upload a folder, or import from GitHub on the left, then click Review."}
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                {/* Compact Score & Verdict Header */}
                {activeReview && (
                  <div className="flex items-center gap-3.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-main)] p-3.5">
                    <ScoreRing score={activeReview.overall_score} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                            verdictPill(activeReview.verdict, isKm).className
                          }`}
                        >
                          {verdictPill(activeReview.verdict, isKm).label}
                        </span>
                        <span className="font-mono text-[11px] text-[var(--text-muted)]">
                          {activeReview.model_used}
                          {activeReview.latency_ms > 0
                            ? ` · ${(activeReview.latency_ms / 1000).toFixed(1)}s`
                            : ""}
                        </span>
                      </div>
                      {activeReview.summary && (
                        <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                          {activeReview.summary}
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {/* TAB 1: ISSUES */}
                {outputTab === "issues" && (
                  <div className="space-y-3.5">
                    {findings.length > 0 ? (
                      <>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {(["all", "critical", "high", "medium", "low"] as const).map((sev) => {
                            const count =
                              sev === "all"
                                ? findings.length
                                : severityCounts[sev as keyof typeof severityCounts];
                            if (sev !== "all" && count === 0) return null;
                            const active = severityFilter === sev;
                            return (
                              <button
                                key={sev}
                                type="button"
                                onClick={() => setSeverityFilter(sev)}
                                className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                                  active
                                    ? "border-[var(--border-strong)] bg-[var(--bg-hover)] text-[var(--text-primary)]"
                                    : "border-[var(--border-subtle)] bg-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                                }`}
                              >
                                {sev === "all"
                                  ? isKm
                                    ? `ទាំងអស់ (${count})`
                                    : `All (${count})`
                                  : `${severityMeta(sev, isKm).label} (${count})`}
                              </button>
                            );
                          })}
                        </div>

                        <div className="space-y-2.5">
                          {filteredFindings.map((f, idx) => {
                            const meta = severityMeta(f.severity, isKm);
                            return (
                              <div
                                key={`${f.file}-${f.line}-${idx}`}
                                className={`rounded-xl border border-[var(--border-subtle)] border-l-[3px] ${meta.border} bg-[var(--bg-main)] p-3.5 text-xs`}
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span
                                      className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${meta.badge}`}
                                    >
                                      {meta.label}
                                    </span>
                                    <span className="font-semibold text-[var(--text-primary)]">
                                      {f.title}
                                    </span>
                                  </div>

                                  {(f.line || f.file) && (
                                    <button
                                      type="button"
                                      onClick={() => handleJumpToLine(f.line, f.file)}
                                      className="inline-flex items-center gap-0.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                                    >
                                      <span>
                                        {workspaceFiles.length > 1 && f.file
                                          ? `${f.file.split("/").pop()}${f.line ? `:${f.line}` : ""}`
                                          : f.line
                                            ? isKm
                                              ? `បន្ទាត់ ${f.line}`
                                              : `L${f.line}`
                                            : f.file}
                                      </span>
                                      <ChevronRight className="h-2.5 w-2.5" />
                                    </button>
                                  )}
                                </div>

                                {f.description && (
                                  <p className="mt-1.5 leading-relaxed text-[var(--text-secondary)]">
                                    {f.description}
                                  </p>
                                )}

                                {f.suggestion && (
                                  <div className="mt-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-[11px] leading-relaxed text-[var(--text-primary)]">
                                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                                      {isKm ? "វិធីកែតម្រូវ៖ " : "Fix: "}
                                    </span>
                                    {f.suggestion}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>

                        {fixedCode && (
                          <div className="overflow-hidden rounded-xl border border-emerald-500/25 bg-[var(--bg-sidebar)]">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-main)] px-3.5 py-2">
                              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                                <Wand2 className="h-3.5 w-3.5 text-emerald-500" />
                                <span>
                                  {isKm ? "កូដដែលបានកែតម្រូវ" : "Fixed Code"}
                                </span>
                              </span>

                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setCompareMode(true);
                                    setOutputTab("fixed");
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
                                >
                                  <Columns2 className="h-3 w-3" />
                                  <span>{isKm ? "ប្រៀបធៀប" : "Compare"}</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={handleApplyFixed}
                                  className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-bg)] px-2.5 py-1 text-[11px] font-medium text-[var(--accent-fg)] transition hover:opacity-90"
                                >
                                  {applied ? <Check className="h-3 w-3" /> : <Wand2 className="h-3 w-3" />}
                                  <span>
                                    {applied
                                      ? isKm
                                        ? "បានដាក់"
                                        : "Applied"
                                      : isKm
                                        ? "ប្រើកូដនេះ"
                                        : "Apply"}
                                  </span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => void handleCopyFixed()}
                                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
                                >
                                  {copied ? (
                                    <Check className="h-3 w-3 text-emerald-500" />
                                  ) : (
                                    <Copy className="h-3 w-3" />
                                  )}
                                  <span>
                                    {copied
                                      ? isKm
                                        ? "បានចម្លង"
                                        : "Copied"
                                      : isKm
                                        ? "ចម្លង"
                                        : "Copy"}
                                  </span>
                                </button>
                              </div>
                            </div>

                            <div className="max-h-[360px] overflow-auto bg-[var(--code-bg)] p-3.5">
                              <SyntaxHighlightedCode
                                code={fixedCode}
                                language={activeFile?.language}
                                showLineNumbers
                              />
                            </div>
                          </div>
                        )}
                      </>
                    ) : (
                      <div className="py-10 text-center text-xs text-[var(--text-muted)]">
                        {streaming
                          ? isKm
                            ? "កំពុងប្រមូលបញ្ហា..."
                            : "Collecting findings..."
                          : isKm
                            ? "គ្មានបញ្ហាត្រូវបានរាយការណ៍។ សូមមើលផ្ទាំង ការពន្យល់។"
                            : "No structured issues listed. Check the Review tab."}
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 2: FULL REVIEW MARKDOWN */}
                {outputTab === "review" && (
                  <div className="space-y-4">
                    {cleanReviewMarkdown ? (
                      <div className="chat-markdown text-sm text-[var(--text-primary)]">
                        <ReactMarkdown
                          remarkPlugins={[remarkGfm]}
                          components={markdownCodeComponents}
                        >
                          {cleanReviewMarkdown}
                        </ReactMarkdown>
                      </div>
                    ) : streaming ? (
                      <div className="flex items-center gap-2 py-6 text-xs text-[var(--text-muted)]">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>{isKm ? "កំពុងសរសេរការវិភាគ..." : "Writing review..."}</span>
                      </div>
                    ) : null}

                    {sources.length > 0 && (
                      <details className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] px-3.5 py-2.5 text-xs">
                        <summary className="cursor-pointer font-medium text-[var(--text-secondary)]">
                          {isKm
                            ? `ប្រភព RAG (${sources.length})`
                            : `RAG References (${sources.length})`}
                        </summary>
                        <div className="mt-2.5 space-y-2">
                          {sources.map((src, idx) => (
                            <div
                              key={`${src.source}-${src.page}-${idx}`}
                              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5"
                            >
                              <div className="font-mono text-[11px] font-medium text-[var(--text-primary)]">
                                [Source {idx + 1}] {src.source} (p.{src.page})
                              </div>
                              <p className="mt-1 line-clamp-3 text-[11px] text-[var(--text-secondary)]">
                                {src.text}
                              </p>
                            </div>
                          ))}
                        </div>
                      </details>
                    )}
                  </div>
                )}

                {/* TAB 3: FIXED CODE */}
                {outputTab === "fixed" && (
                  <div>
                    {fixedCode ? (
                      <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--code-bg)]">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--code-header)] px-3.5 py-2">
                          <span className="text-xs font-medium text-[var(--text-primary)]">
                            {isKm ? "កូដដែលបានកែតម្រូវ" : "Fixed Code"}
                          </span>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setCompareMode((prev) => !prev)}
                              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                                compareMode
                                  ? "border-[var(--border-strong)] bg-[var(--bg-hover)] text-[var(--text-primary)]"
                                  : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                              }`}
                            >
                              <Columns2 className="h-3 w-3" />
                              <span>{isKm ? "ប្រៀបធៀប" : "Compare"}</span>
                            </button>

                            <button
                              type="button"
                              onClick={handleApplyFixed}
                              className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-bg)] px-2.5 py-1 text-[11px] font-medium text-[var(--accent-fg)] transition hover:opacity-90"
                            >
                              {applied ? <Check className="h-3 w-3" /> : <Wand2 className="h-3 w-3" />}
                              <span>{applied ? (isKm ? "បានដាក់" : "Applied") : isKm ? "ប្រើកូដនេះ" : "Apply"}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => void handleCopyFixed()}
                              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
                            >
                              {copied ? (
                                <Check className="h-3 w-3 text-emerald-500" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                              <span>{copied ? (isKm ? "បានចម្លង" : "Copied") : isKm ? "ចម្លង" : "Copy"}</span>
                            </button>

                            <button
                              type="button"
                              onClick={handleDownloadFixed}
                              title={isKm ? "ទាញយកកូដ" : "Download code"}
                              className="inline-flex items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                            >
                              <Download className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        {compareMode ? (
                          <div className="grid grid-cols-1 divide-y divide-[var(--border-subtle)] xl:grid-cols-2 xl:divide-x xl:divide-y-0">
                            <div className="min-w-0">
                              <div className="border-b border-[var(--border-subtle)] bg-rose-500/5 px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                                {isKm ? "កូដដើម" : "Original"}
                              </div>
                              <div className="overflow-x-auto p-3.5">
                                <SyntaxHighlightedCode
                                  code={code}
                                  language={activeFile?.language}
                                  showLineNumbers
                                />
                              </div>
                            </div>
                            <div className="min-w-0">
                              <div className="border-b border-[var(--border-subtle)] bg-emerald-500/5 px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                                {isKm ? "កូដកែតម្រូវ" : "Fixed"}
                              </div>
                              <div className="overflow-x-auto p-3.5">
                                <SyntaxHighlightedCode
                                  code={fixedCode}
                                  language={activeFile?.language}
                                  showLineNumbers
                                />
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="overflow-x-auto p-4">
                            <SyntaxHighlightedCode
                              code={fixedCode}
                              language={activeFile?.language}
                              showLineNumbers
                            />
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="py-10 text-center text-xs text-[var(--text-muted)]">
                        {streaming
                          ? isKm
                            ? "កំពុងបង្កើតកូដកែតម្រូវ..."
                            : "Generating fixed code..."
                          : isKm
                            ? "មិនទាន់មានកូដកែតម្រូវទេ។"
                            : "No fixed code snippet was generated."}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      </main>

      {/* Slide-Over History & RAG Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            onClick={() => setDrawerOpen(false)}
            className="fixed inset-0 bg-black/40 backdrop-blur-[1px]"
          />
          <aside className="relative z-10 flex h-full w-84 max-w-full flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-sidebar)] p-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <span className="text-sm font-semibold">
                {isKm ? "ប្រវត្តិ និងឯកសារ RAG" : "History & RAG Context"}
              </span>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="rounded-lg p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="my-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
              <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                <span className="font-medium text-[var(--text-primary)]">RAG Context</span>
                <span className="font-mono text-[11px] text-[var(--text-muted)]">
                  {ragPdfCount} PDF · {ragCodeCount} Code
                </span>
              </div>
              <input
                ref={ragUploadRef}
                type="file"
                multiple
                className="hidden"
                onChange={(e) => void handleIndexRagFiles(e.target.files)}
              />
              <button
                type="button"
                disabled={indexingCode}
                onClick={() => ragUploadRef.current?.click()}
                className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] py-1.5 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)] disabled:opacity-50"
              >
                {indexingCode ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                <span>{isKm ? "បញ្ចូលកូដទៅ RAG" : "Add Code Files to RAG"}</span>
              </button>
              {codeDocs.length > 0 && (
                <div className="mt-2 max-h-28 space-y-1 overflow-y-auto">
                  {codeDocs.map((d) => (
                    <div
                      key={d.id}
                      className="flex items-center justify-between gap-2 rounded-lg bg-[var(--bg-main)] px-2 py-1 text-[11px]"
                    >
                      <span className="truncate font-mono text-[var(--text-secondary)]">
                        {d.filename}
                      </span>
                      <button
                        type="button"
                        disabled={deletingDocId === d.id}
                        onClick={() => void handleDeleteCodeDoc(d.id)}
                        className="shrink-0 rounded p-0.5 text-[var(--text-muted)] hover:text-rose-500"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              {isKm ? "ប្រវត្តិត្រួតពិនិត្យ" : "Saved Reviews"} ({reviews.length})
            </div>

            <div className="min-h-0 flex-1 space-y-1 overflow-y-auto">
              {reviews.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-10 text-center text-xs text-[var(--text-muted)]">
                  <Gauge className="mb-2 h-5 w-5 opacity-50" />
                  <p>{isKm ? "មិនទាន់មានប្រវត្តិទេ" : "No reviews yet."}</p>
                </div>
              ) : (
                reviews.map((rev) => {
                  const isActive = activeReview?.id === rev.id;
                  const scoreCls = scoreColorClasses(rev.overall_score);
                  return (
                    <div
                      key={rev.id}
                      onClick={() => handleSelectReview(rev)}
                      className={`group flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs transition ${
                        isActive
                          ? "border-[var(--border-strong)] bg-[var(--bg-surface)]"
                          : "border-transparent hover:bg-[var(--bg-surface)]/70"
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-medium text-[var(--text-primary)]">
                          {rev.title}
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                          <span className={`font-mono font-semibold ${scoreCls.text}`}>
                            {rev.overall_score}/100
                          </span>
                          <span>·</span>
                          <span>
                            {rev.findings.length} {isKm ? "បញ្ហា" : "issues"}
                          </span>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-0.5">
                        <button
                          type="button"
                          disabled={exportingPdfId === rev.id}
                          onClick={(e) => void handleExportPdf(rev, e)}
                          title={isKm ? "ទាញយក PDF" : "Download PDF"}
                          className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                        >
                          {exportingPdfId === rev.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <FileDown className="h-3.5 w-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => void handleDeleteReview(rev.id, e)}
                          title={isKm ? "លុប" : "Delete"}
                          className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-500"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
