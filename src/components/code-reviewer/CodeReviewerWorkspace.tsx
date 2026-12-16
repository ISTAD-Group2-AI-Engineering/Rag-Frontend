"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Bug,
  Check,
  CheckCircle2,
  ChevronRight,
  Code2,
  Columns2,
  Copy,
  Database,
  Download,
  FileCode2,
  FileDown,
  FileText,
  FolderUp,
  Gauge,
  GitBranch,
  History,
  Info,
  Loader2,
  Moon,
  Play,
  ShieldAlert,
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
    labelEn: "Python · Security",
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
    labelEn: "TypeScript · Async",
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
    labelEn: "Python · Perf",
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
  "py",
  "pyi",
  "js",
  "mjs",
  "cjs",
  "jsx",
  "ts",
  "tsx",
  "java",
  "kt",
  "go",
  "rs",
  "c",
  "h",
  "cpp",
  "cc",
  "hpp",
  "cs",
  "php",
  "rb",
  "swift",
  "scala",
  "sql",
  "sh",
  "bash",
  "ps1",
  "yaml",
  "yml",
  "json",
  "toml",
  "xml",
  "html",
  "css",
  "scss",
  "md",
  "dockerfile",
  "diff",
  "patch",
]);

const SKIP_FOLDER_SEGMENTS = new Set([
  "node_modules",
  ".git",
  ".next",
  ".nuxt",
  "dist",
  "build",
  "out",
  "__pycache__",
  ".venv",
  "venv",
  ".pytest_cache",
  ".idea",
  ".vscode",
  "target",
  "vendor",
  "coverage",
]);

const SKIP_LOCKFILES = new Set([
  "package-lock.json",
  "yarn.lock",
  "pnpm-lock.yaml",
  "poetry.lock",
  "cargo.lock",
]);

const EXT_LABELS: Record<string, string> = {
  py: "Python",
  ts: "TypeScript",
  tsx: "TSX",
  js: "JavaScript",
  jsx: "JSX",
  java: "Java",
  go: "Go",
  rs: "Rust",
  c: "C",
  cpp: "C++",
  cs: "C#",
  php: "PHP",
  rb: "Ruby",
  kt: "Kotlin",
  swift: "Swift",
  sql: "SQL",
  sh: "Shell",
  json: "JSON",
  yaml: "YAML",
  yml: "YAML",
  html: "HTML",
  css: "CSS",
  md: "Markdown",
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
  if (base === "dockerfile" || base === "makefile" || base === "requirements.txt") {
    return true;
  }
  const ext = base.includes(".") ? base.split(".").pop() || "" : "";
  return SUPPORTED_CODE_EXTS.has(ext);
}

function stripTrailingJsonBlock(md: string): string {
  const idx = md.lastIndexOf("```json");
  if (idx !== -1) {
    return md.slice(0, idx).trim();
  }
  return md.trim();
}

function extractFallbackCodeBlock(md: string): string {
  const clean = stripTrailingJsonBlock(md);
  const regex = /```([a-zA-Z0-9_+-]*)\n([\s\S]*?)```/g;
  let last = "";
  let match: RegExpExecArray | null;
  while ((match = regex.exec(clean)) !== null) {
    if ((match[1] || "").toLowerCase() !== "json" && match[2].trim()) {
      last = match[2].trim();
    }
  }
  return last;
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
        badge: "bg-rose-500/12 text-rose-600 dark:text-rose-400 border-rose-500/25",
        dot: "bg-rose-500",
        icon: ShieldAlert,
      };
    case "high":
      return {
        label: isKm ? "ខ្ពស់" : "High",
        border: "border-l-orange-500",
        badge: "bg-orange-500/12 text-orange-600 dark:text-orange-400 border-orange-500/25",
        dot: "bg-orange-500",
        icon: AlertTriangle,
      };
    case "medium":
      return {
        label: isKm ? "មធ្យម" : "Medium",
        border: "border-l-amber-500",
        badge: "bg-amber-500/12 text-amber-600 dark:text-amber-400 border-amber-500/25",
        dot: "bg-amber-500",
        icon: AlertCircle,
      };
    case "low":
      return {
        label: isKm ? "ទាប" : "Low",
        border: "border-l-sky-500",
        badge: "bg-sky-500/12 text-sky-600 dark:text-sky-400 border-sky-500/25",
        dot: "bg-sky-500",
        icon: Info,
      };
    default:
      return {
        label: isKm ? "ព័ត៌មាន" : "Info",
        border: "border-l-zinc-400",
        badge: "bg-[var(--bg-hover)] text-[var(--text-secondary)] border-[var(--border-subtle)]",
        dot: "bg-zinc-400",
        icon: Info,
      };
  }
}

function scoreColorClasses(score: number) {
  if (score >= 80) {
    return { stroke: "stroke-emerald-500", text: "text-emerald-600 dark:text-emerald-400" };
  }
  if (score >= 50) {
    return { stroke: "stroke-amber-500", text: "text-amber-600 dark:text-amber-400" };
  }
  return { stroke: "stroke-rose-500", text: "text-rose-600 dark:text-rose-400" };
}

function verdictPill(verdict: string, isKm: boolean): { label: string; className: string } {
  if (verdict === "approve") {
    return {
      label: isKm ? "ល្អប្រសើរ" : "Looks Good",
      className: "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
    };
  }
  if (verdict === "request_changes") {
    return {
      label: isKm ? "ត្រូវកែតម្រូវ" : "Changes Needed",
      className: "border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400",
    };
  }
  return {
    label: isKm ? "មានការណែនាំ" : "Suggestions",
    className: "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400",
  };
}

function ScoreRing({ score }: { score: number }) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const radius = 24;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;
  const colors = scoreColorClasses(clamped);

  return (
    <div className="relative flex h-16 w-16 shrink-0 items-center justify-center">
      <svg className="-rotate-90 h-16 w-16" viewBox="0 0 60 60" aria-hidden="true">
        <circle
          cx="30"
          cy="30"
          r={radius}
          fill="none"
          strokeWidth="5"
          className="stroke-[var(--border-subtle)]"
        />
        <circle
          cx="30"
          cy="30"
          r={radius}
          fill="none"
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className={`${colors.stroke} transition-all duration-500`}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className={`font-mono text-base font-bold leading-none ${colors.text}`}>
          {clamped}
        </span>
        <span className="mt-0.5 text-[9px] font-medium text-[var(--text-muted)]">/100</span>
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

  // Multi-file workspace state (supports single snippet, multi-file upload, folder upload, or GitHub repo)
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

  // GitHub import panel state
  const [githubPanelOpen, setGithubPanelOpen] = useState(false);
  const [githubUrl, setGithubUrl] = useState("");
  const [githubBranch, setGithubBranch] = useState("");
  const [fetchingGithub, setFetchingGithub] = useState(false);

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
  const gutterRef = useRef<HTMLDivElement | null>(null);

  // Ensure folder input gets webkitdirectory attribute cleanly
  useEffect(() => {
    if (folderLoadRef.current) {
      folderLoadRef.current.setAttribute("webkitdirectory", "");
      folderLoadRef.current.setAttribute("directory", "");
    }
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
      // keep UI clean; errors show on review action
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

  const codeLines = useMemo(() => code.split("\n"), [code]);
  const lineCount = Math.max(1, codeLines.length);
  const charCount = code.length;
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
    setInfoBanner(
      skipped > 0
        ? isKm
          ? `បានផ្ទុកឯកសារកូដ ${loaded.length} (រំលង ${skipped} ឯកសារមិនពាក់ព័ន្ធ/ធំពេក)។`
          : `Loaded ${loaded.length} code file${loaded.length === 1 ? "" : "s"} (${skipped} non-code or oversized skipped).`
        : isKm
          ? `បានផ្ទុកឯកសារកូដ ${loaded.length} រួចរាល់សម្រាប់ត្រួតពិនិត្យ។`
          : `Loaded ${loaded.length} code file${loaded.length === 1 ? "" : "s"} ready for review.`,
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
      await ingestLocalCodeFiles(entries, `Folder: ${firstFolder}`);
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
      ? `Folder: ${entries[0]?.folderName?.split("/")[0] || "Dropped"}`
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
    setError(null);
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
      setSourceBadge(`GitHub: ${result.repo}@${result.branch}`);
      setGithubPanelOpen(false);
      setHighlightedLine(null);
      setInfoBanner(
        isKm
          ? `បានទាញយក ${loaded.length} ឯកសារពី ${result.repo} (${result.branch})។`
          : `Imported ${loaded.length} file${loaded.length === 1 ? "" : "s"} from ${result.repo} (${result.branch})${
              result.skipped_count > 0 ? ` · ${result.skipped_count} more in repo` : ""
            }.`,
      );
    } catch (err) {
      setError(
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
    if (gutterRef.current && textareaRef.current) {
      gutterRef.current.scrollTop = textareaRef.current.scrollTop;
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
      const lineHeight = 24;
      const targetTop = Math.max(0, (line - 4) * lineHeight);
      textareaRef.current.scrollTo({ top: targetTop, behavior: "smooth" });
      if (gutterRef.current) {
        gutterRef.current.scrollTo({ top: targetTop, behavior: "smooth" });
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
      await codeReviewerApi.downloadReviewPdf(review.id, `code-review-${review.id}-${safeTitle}.pdf`);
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
    if (activeReview?.patched_code?.trim()) return activeReview.patched_code.trim();
    if (!streaming && streamMarkdown) return extractFallbackCodeBlock(streamMarkdown);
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

  return (
    <div
      className={`flex w-full flex-col bg-[var(--bg-main)] text-[var(--text-primary)] ${
        embedded ? "min-h-0 flex-1 overflow-hidden" : "h-screen"
      }`}
    >
      {/* Header: Full standalone header OR compact embedded studio sub-bar */}
      {embedded ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-main)] px-4 py-2 sm:px-5">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-violet-600 text-white">
              <Code2 className="h-3.5 w-3.5" />
            </span>
            <span className="text-xs font-semibold text-[var(--text-primary)]">
              {isKm ? "ស្ទូឌីយោត្រួតពិនិត្យកូដ" : "Code Reviewer Studio"}
            </span>
            <span className="hidden rounded-full border border-violet-500/30 bg-violet-500/10 px-2 py-0.5 text-[10px] font-semibold text-violet-600 sm:inline-block dark:text-violet-400">
              {isKm ? "ឯកសារ · ថត · GitHub · PDF" : "Files · Folder · GitHub · PDF"}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <ModelSelector
              models={modelItems}
              selectedModel={selectedModel || capabilities?.default_model || ""}
              onSelectModel={setSelectedModel}
              ollamaReachable={ollamaReachable}
              direction="down"
              align="right"
              compact
            />

            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
            >
              <History className="h-3.5 w-3.5" />
              <span>{isKm ? "ប្រវត្តិ និង RAG" : "History & RAG"}</span>
              {reviews.length > 0 && (
                <span className="rounded-md bg-[var(--bg-hover)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--text-primary)]">
                  {reviews.length}
                </span>
              )}
            </button>
          </div>
        </div>
      ) : (
        <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-main)]/95 px-4 backdrop-blur sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-xl border border-transparent px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-subtle)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{isKm ? "ជជែក RAG" : "Chat"}</span>
            </Link>

            <span className="h-4 w-px bg-[var(--border-subtle)]" />

            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-violet-600 text-white shadow-sm">
                <Code2 className="h-4 w-4" />
              </span>
              <span className="truncate text-sm font-semibold tracking-tight">
                {isKm ? "ស្ទូឌីយោត្រួតពិនិត្យកូដ" : "Code Reviewer Studio"}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="hidden sm:block">
              <ModelSelector
                models={modelItems}
                selectedModel={selectedModel || capabilities?.default_model || ""}
                onSelectModel={setSelectedModel}
                ollamaReachable={ollamaReachable}
                direction="down"
                align="right"
                compact
              />
            </div>

            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
            >
              <History className="h-3.5 w-3.5" />
              <span className="hidden md:inline">{isKm ? "ប្រវត្តិ និង RAG" : "History & RAG"}</span>
              {reviews.length > 0 && (
                <span className="rounded-md bg-[var(--bg-hover)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--text-primary)]">
                  {reviews.length}
                </span>
              )}
            </button>

            <div className="flex items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5 text-[11px] font-medium">
              <button
                type="button"
                onClick={() => setLanguage("en")}
                className={`rounded-lg px-2 py-1 transition ${
                  language === "en"
                    ? "bg-[var(--accent-bg)] text-[var(--accent-fg)]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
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
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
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

      {/* Main Split 2-Column Workspace */}
      <main className="mx-auto grid min-h-0 w-full max-w-[1480px] flex-1 grid-cols-1 gap-4 p-3 sm:gap-5 sm:p-4 lg:grid-cols-12">
        {/* LEFT (6 cols): Interactive Multi-File Editor + Folder & GitHub Importer */}
        <section
          onDragOver={(e) => {
            e.preventDefault();
            setIsDraggingFile(true);
          }}
          onDragLeave={() => setIsDraggingFile(false)}
          onDrop={(e) => void handleEditorDrop(e)}
          className={`relative flex min-h-0 flex-col overflow-hidden rounded-2xl border bg-[var(--bg-surface)] shadow-sm transition lg:col-span-6 ${
            isDraggingFile
              ? "border-violet-500 ring-2 ring-violet-500/20"
              : "border-[var(--border-subtle)]"
          }`}
        >
          {/* Drag-drop overlay */}
          {isDraggingFile && (
            <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center bg-[var(--bg-surface)]/92 backdrop-blur-xs">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-500/15 text-violet-500">
                <FolderUp className="h-6 w-6" />
              </div>
              <p className="mt-3 text-sm font-semibold text-[var(--text-primary)]">
                {isKm ? "ទម្លាក់ឯកសារ ឬថតកូដនៅទីនេះ" : "Drop code files or an entire folder here"}
              </p>
            </div>
          )}

          {/* Top Bar: Active File + Upload File + Upload Folder + GitHub */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/60 px-3.5 py-2">
            <div className="flex min-w-0 items-center gap-2">
              <FileCode2 className="h-4 w-4 shrink-0 text-violet-500" />
              <input
                type="text"
                value={filename}
                onChange={(e) => updateActiveFile({ filename: e.target.value })}
                aria-label="Filename"
                placeholder="filename.py"
                className="w-32 rounded-md bg-transparent px-1 py-0.5 font-mono text-xs font-semibold text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:bg-[var(--bg-main)] sm:w-44"
              />
              <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                {languageLabel}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1">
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
                title={isKm ? "ផ្ទុកឯកសារកូដ" : "Upload source file(s)"}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>{isKm ? "ឯកសារ" : "File"}</span>
              </button>

              <button
                type="button"
                onClick={() => folderLoadRef.current?.click()}
                title={isKm ? "ផ្ទុកថតកូដទាំងមូល" : "Upload a folder of source code"}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                <FolderUp className="h-3.5 w-3.5" />
                <span>{isKm ? "ថត" : "Folder"}</span>
              </button>

              <button
                type="button"
                onClick={() => setGithubPanelOpen((prev) => !prev)}
                aria-expanded={githubPanelOpen}
                title={isKm ? "នាំចូលកូដពី GitHub" : "Import code from a GitHub URL"}
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-medium transition ${
                  githubPanelOpen
                    ? "border-violet-500/40 bg-violet-500/12 text-violet-600 dark:text-violet-400"
                    : "border-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                }`}
              >
                <GitBranch className="h-3.5 w-3.5" />
                <span>GitHub</span>
              </button>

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
                  className="rounded-lg px-2 py-1 text-xs font-medium text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                >
                  {isKm ? "សម្អាត" : "Clear"}
                </button>
              )}
            </div>
          </div>

          {/* Inline GitHub Import Drawer Bar */}
          {githubPanelOpen && (
            <form
              onSubmit={(e) => void handleFetchGithub(e)}
              className="flex flex-wrap items-center gap-2 border-b border-violet-500/25 bg-violet-500/6 px-3.5 py-2.5 text-xs"
            >
              <GitBranch className="h-4 w-4 shrink-0 text-violet-500" />
              <input
                type="text"
                value={githubUrl}
                onChange={(e) => setGithubUrl(e.target.value)}
                placeholder="https://github.com/owner/repo (or /tree/main/src or /blob/main/file.py)"
                className="min-w-[200px] flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:border-violet-500"
              />
              <input
                type="text"
                value={githubBranch}
                onChange={(e) => setGithubBranch(e.target.value)}
                placeholder={isKm ? "សាខា (ជម្រើស)" : "branch (optional)"}
                className="w-28 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:border-violet-500"
              />
              <button
                type="submit"
                disabled={!githubUrl.trim() || fetchingGithub}
                className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-violet-500 disabled:opacity-50"
              >
                {fetchingGithub ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                <span>{isKm ? "ទាញកូដ" : "Fetch"}</span>
              </button>
            </form>
          )}

          {/* Multi-File Strip (shown when Folder or GitHub loads >1 file) */}
          {workspaceFiles.length > 1 ? (
            <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-main)]/60 px-3.5 py-2 text-[11px]">
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {sourceBadge && (
                    <span className="rounded-md border border-violet-500/30 bg-violet-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-violet-600 dark:text-violet-400">
                      {sourceBadge}
                    </span>
                  )}
                  <span className="text-[var(--text-secondary)]">
                    {isKm
                      ? `បានជ្រើស ${selectedFiles.length}/${workspaceFiles.length} ឯកសារ (អតិបរមា 15)`
                      : `${selectedFiles.length}/${workspaceFiles.length} selected for review (max 15)`}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setWorkspaceFiles((prev) =>
                        prev.map((f, idx) => ({ ...f, selected: idx < 15 })),
                      )
                    }
                    className="rounded px-1.5 py-0.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                  >
                    {isKm ? "ជ្រើសទាំងអស់" : "All"}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setWorkspaceFiles((prev) => prev.map((f) => ({ ...f, selected: false })))
                    }
                    className="rounded px-1.5 py-0.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                  >
                    {isKm ? "មិនជ្រើស" : "None"}
                  </button>
                </div>
              </div>

              <div className="flex max-h-20 flex-wrap gap-1 overflow-y-auto">
                {workspaceFiles.map((wf) => {
                  const isCurrent = wf.id === activeFile?.id;
                  return (
                    <div
                      key={wf.id}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 font-mono text-[11px] transition ${
                        isCurrent
                          ? "border-violet-500/50 bg-violet-500/12 text-[var(--text-primary)]"
                          : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]"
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
                        className="max-w-44 truncate text-left"
                        title={wf.filename}
                      >
                        {wf.filename}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            /* Quick Sample Presets Strip (when single editor mode) */
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-3.5 py-1.5 text-[11px]">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-medium text-[var(--text-muted)]">
                  {isKm ? "គំរូ៖" : "Samples:"}
                </span>
                {SAMPLE_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleApplyPreset(preset)}
                    className={`rounded-lg border px-2 py-0.5 font-medium transition ${
                      filename === preset.filename && code === preset.code
                        ? "border-violet-500/40 bg-violet-500/12 text-violet-600 dark:text-violet-400"
                        : "border-[var(--border-subtle)] bg-[var(--bg-main)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {isKm ? preset.labelKm : preset.labelEn}
                  </button>
                ))}
              </div>
              <span className="font-mono text-[10px] text-[var(--text-muted)]">
                {lineCount} {isKm ? "បន្ទាត់" : lineCount === 1 ? "line" : "lines"} · {charCount}{" "}
                {isKm ? "តួអក្សរ" : "chars"}
              </span>
            </div>
          )}

          {/* Subtle info notice after Folder/GitHub load */}
          {infoBanner && (
            <div className="flex items-center justify-between gap-2 border-b border-emerald-500/20 bg-emerald-500/8 px-3.5 py-1.5 text-[11px] text-emerald-700 dark:text-emerald-400">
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

          {/* Code Editor with Scroll-Synced Line Numbers */}
          <div className="flex min-h-0 flex-1 overflow-hidden bg-[var(--bg-sidebar)]/40">
            <div
              ref={gutterRef}
              aria-hidden="true"
              className="w-12 shrink-0 select-none overflow-hidden border-r border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/70 py-4 pr-2.5 text-right font-mono text-xs leading-6 text-[var(--text-muted)]"
            >
              {Array.from({ length: lineCount }, (_, i) => {
                const ln = i + 1;
                const isHl = highlightedLine === ln;
                return (
                  <div
                    key={ln}
                    className={`rounded-r px-1 transition ${
                      isHl ? "bg-violet-500/20 font-bold text-violet-500" : ""
                    }`}
                  >
                    {ln}
                  </div>
                );
              })}
            </div>
            <textarea
              ref={textareaRef}
              value={code}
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
                  : "Paste code, drag & drop a folder, or import from GitHub..."
              }
              className="min-h-[240px] flex-1 resize-none overflow-y-auto bg-transparent p-4 font-mono text-[13px] leading-6 text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
            />
          </div>

          {/* Review Options Bar: Focus Chips + Strictness + RAG Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/40 px-3.5 py-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {FOCUS_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = focus.includes(opt.id);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => toggleFocus(opt.id)}
                    aria-pressed={active}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                      active
                        ? "border-violet-500/40 bg-violet-500/12 text-violet-600 dark:text-violet-400"
                        : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <Icon className="h-3 w-3" />
                    <span>{isKm ? opt.labelKm : opt.labelEn}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <div className="flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-main)] p-0.5 text-[11px]">
                {STRICTNESS_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setStrictness(opt.id)}
                    className={`rounded-md px-2 py-0.5 font-medium transition ${
                      strictness === opt.id
                        ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                        : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {isKm ? opt.labelKm : opt.labelEn}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setIncludeRag((prev) => !prev)}
                title={
                  isKm
                    ? "បើក/បិទការស្វែងរកគោលការណ៍ពីឯកសារ PDF និងកូដក្នុង RAG"
                    : "Toggle RAG lookup against uploaded PDF guidelines & codebase"
                }
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                  includeRag
                    ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)]"
                }`}
              >
                <Database className="h-3 w-3" />
                <span>
                  RAG {includeRag ? `(${ragPdfCount + ragCodeCount})` : isKm ? "បិទ" : "Off"}
                </span>
              </button>
            </div>
          </div>

          {/* Bottom Instruction + Primary Action */}
          <div className="flex items-center gap-2.5 border-t border-[var(--border-subtle)] p-3">
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !streaming) void handleReview();
              }}
              placeholder={
                isKm
                  ? "កំណត់ចំណាំបន្ថែម (ជម្រើស)..."
                  : "Optional instructions (e.g., check auth edge cases)..."
              }
              className="min-w-0 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] px-3.5 py-2 text-xs text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--border-strong)]"
            />

            {streaming ? (
              <button
                type="button"
                onClick={handleStop}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/12 px-4 py-2 text-xs font-semibold text-rose-600 transition hover:bg-rose-500/20 dark:text-rose-400"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                <span>{isKm ? "បញ្ឈប់" : "Stop"}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleReview()}
                disabled={selectedFiles.length === 0}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-violet-500 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>
                  {selectedFiles.length > 1
                    ? isKm
                      ? `ត្រួតពិនិត្យ ${selectedFiles.length} ឯកសារ`
                      : `Review ${selectedFiles.length} Files`
                    : isKm
                      ? "ត្រួតពិនិត្យកូដ"
                      : "Review Code"}
                </span>
                <kbd className="ml-1 hidden rounded bg-white/15 px-1.5 py-0.5 font-mono text-[10px] font-medium sm:inline">
                  Ctrl↵
                </kbd>
              </button>
            )}
          </div>
        </section>

        {/* RIGHT (6 cols): Interactive Review Report + Export PDF Report */}
        <section className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-sm lg:col-span-6">
          {/* Output Header + Segmented Tabs + Export PDF */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/60 px-4 py-2">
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
                <AlertCircle className="h-3.5 w-3.5" />
                <span>{isKm ? "បញ្ហា" : "Issues"}</span>
                {findings.length > 0 && (
                  <span className="rounded-md bg-violet-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-violet-600 dark:text-violet-400">
                    {findings.length}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setOutputTab("review")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-medium transition ${
                  outputTab === "review"
                    ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                <span>{isKm ? "ការពន្យល់" : "Full Review"}</span>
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
                <Wand2 className="h-3.5 w-3.5" />
                <span>{isKm ? "កូដកែតម្រូវ" : "Fixed Code"}</span>
                {fixedCode && <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />}
              </button>
            </div>

            <div className="flex items-center gap-2">
              {streaming ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-500/30 bg-violet-500/10 px-2.5 py-1 text-[11px] font-medium text-violet-600 dark:text-violet-400">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  <span>{isKm ? "កំពុងវិភាគ..." : "Analyzing..."}</span>
                </span>
              ) : activeReview ? (
                <button
                  type="button"
                  disabled={exportingPdfId === activeReview.id}
                  onClick={() => void handleExportPdf(activeReview)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-500/20 disabled:opacity-50 dark:text-emerald-400"
                >
                  {exportingPdfId === activeReview.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <FileDown className="h-3.5 w-3.5" />
                  )}
                  <span>{isKm ? "របាយការណ៍ PDF" : "PDF Report"}</span>
                </button>
              ) : null}
            </div>
          </div>

          {/* Scrollable Review Content */}
          <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
            {error && (
              <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs text-rose-600 dark:text-rose-400">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <div className="flex-1">{error}</div>
                <button
                  type="button"
                  onClick={() => setError(null)}
                  className="rounded p-0.5 opacity-70 hover:opacity-100"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Live Agent Steps Bar */}
            {liveSteps.length > 0 && streaming && (
              <div className="mb-4 flex flex-wrap gap-1.5">
                {liveSteps.map((st, idx) => (
                  <div
                    key={`${st.step}-${idx}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-main)] px-2.5 py-1 text-[11px]"
                  >
                    {st.status === "done" ? (
                      <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                    ) : (
                      <Loader2 className="h-3 w-3 animate-spin text-violet-500" />
                    )}
                    <span className="font-medium text-[var(--text-primary)]">{st.summary}</span>
                    {st.duration_ms > 0 && (
                      <span className="font-mono text-[10px] text-[var(--text-muted)]">
                        {st.duration_ms}ms
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Empty State */}
            {!cleanReviewMarkdown && !fixedCode && !streaming && !activeReview ? (
              <div className="flex h-full flex-col items-center justify-center py-8 text-center">
                <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-violet-500/30 bg-violet-500/10 text-violet-500">
                  <Sparkles className="h-6 w-6" />
                </div>
                <h2 className="text-base font-semibold text-[var(--text-primary)]">
                  {isKm ? "រួចរាល់សម្រាប់ត្រួតពិនិត្យកូដ" : "Ready to review your code"}
                </h2>
                <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-[var(--text-secondary)]">
                  {isKm
                    ? "បិទភ្ជាប់កូដ ផ្ទុកថតកូដ ឬនាំចូលពី GitHub ខាងឆ្វេង រួចចុច ត្រួតពិនិត្យកូដ។ បន្ទាប់មកអ្នកអាចទាញយករបាយការណ៍ជា PDF។"
                    : "Paste code, upload a folder, or import a GitHub repo on the left. Get findings, fixed code, and a downloadable PDF report."}
                </p>

                <div className="mt-6 grid w-full max-w-md grid-cols-1 gap-2 text-left sm:grid-cols-3">
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] p-3">
                    <FolderUp className="h-4 w-4 text-violet-500" />
                    <div className="mt-2 text-xs font-semibold text-[var(--text-primary)]">
                      {isKm ? "ថត និង GitHub" : "Folder & GitHub"}
                    </div>
                    <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                      {isKm ? "ពិនិត្យច្រើនឯកសារក្នុងពេលតែមួយ" : "Review folders or public repos"}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] p-3">
                    <ShieldAlert className="h-4 w-4 text-rose-500" />
                    <div className="mt-2 text-xs font-semibold text-[var(--text-primary)]">
                      {isKm ? "Static + RAG" : "Static + RAG"}
                    </div>
                    <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                      {isKm ? "ស្កេនសុវត្ថិភាព និងគោលការណ៍ PDF" : "AST checks + PDF guidelines"}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] p-3">
                    <FileDown className="h-4 w-4 text-emerald-500" />
                    <div className="mt-2 text-xs font-semibold text-[var(--text-primary)]">
                      {isKm ? "របាយការណ៍ PDF" : "PDF Report"}
                    </div>
                    <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                      {isKm ? "នាំចេញរបាយការណ៍ពេញលេញជា PDF" : "Export full review report as PDF"}
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                {/* Score & Verdict Hero Summary Card */}
                {activeReview && (
                  <div className="flex flex-col gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-main)] p-4 sm:flex-row sm:items-center">
                    <ScoreRing score={activeReview.overall_score} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                              verdictPill(activeReview.verdict, isKm).className
                            }`}
                          >
                            {verdictPill(activeReview.verdict, isKm).label}
                          </span>
                          <span className="truncate font-mono text-[11px] text-[var(--text-muted)]">
                            {activeReview.model_used}
                            {activeReview.latency_ms > 0
                              ? ` · ${(activeReview.latency_ms / 1000).toFixed(1)}s`
                              : ""}
                          </span>
                        </div>
                      </div>

                      {activeReview.summary && (
                        <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                          {activeReview.summary}
                        </p>
                      )}

                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                        {(
                          [
                            ["critical", severityCounts.critical],
                            ["high", severityCounts.high],
                            ["medium", severityCounts.medium],
                            ["low", severityCounts.low],
                          ] as const
                        ).map(([sev, count]) => {
                          if (count === 0) return null;
                          const meta = severityMeta(sev, isKm);
                          return (
                            <span
                              key={sev}
                              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-medium ${meta.badge}`}
                            >
                              <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />
                              <span>
                                {count} {meta.label}
                              </span>
                            </span>
                          );
                        })}
                        {findings.length === 0 && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 font-medium text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 className="h-3 w-3" />
                            <span>{isKm ? "គ្មានបញ្ហាធ្ងន់ធ្ងរ" : "No critical issues found"}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 1: ISSUES */}
                {outputTab === "issues" && (
                  <div className="space-y-4">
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
                                    ? "border-violet-500/40 bg-violet-500/12 text-violet-600 dark:text-violet-400"
                                    : "border-[var(--border-subtle)] bg-[var(--bg-main)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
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
                                className={`rounded-xl border border-[var(--border-subtle)] border-l-[3px] ${meta.border} bg-[var(--bg-main)] p-3.5 text-xs transition hover:border-[var(--border-strong)]`}
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span
                                      className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${meta.badge}`}
                                    >
                                      {meta.label}
                                    </span>
                                    <span className="font-semibold text-[var(--text-primary)]">
                                      {f.title}
                                    </span>
                                  </div>

                                  <div className="flex items-center gap-1.5">
                                    {f.category && (
                                      <span className="rounded-md bg-[var(--bg-hover)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                                        {f.category}
                                      </span>
                                    )}
                                    {(f.line || f.file) && (
                                      <button
                                        type="button"
                                        onClick={() => handleJumpToLine(f.line, f.file)}
                                        title={isKm ? "លោតទៅកូដនេះ" : "Jump to file & line in editor"}
                                        className="inline-flex items-center gap-0.5 rounded-md border border-violet-500/30 bg-violet-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-violet-600 transition hover:bg-violet-500/20 dark:text-violet-400"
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
                                </div>

                                {f.description && (
                                  <p className="mt-2 leading-relaxed text-[var(--text-secondary)]">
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

                                {f.source_citation && (
                                  <div className="mt-2 font-mono text-[10px] text-[var(--text-muted)]">
                                    {f.source_citation}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>

                        {fixedCode && (
                          <button
                            type="button"
                            onClick={() => setOutputTab("fixed")}
                            className="flex w-full items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/8 px-4 py-3 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-500/15 dark:text-emerald-400"
                          >
                            <span className="inline-flex items-center gap-2">
                              <Wand2 className="h-4 w-4" />
                              <span>
                                {isKm
                                  ? "មើល និងអនុវត្តកូដដែលបានកែតម្រូវ"
                                  : "View & Apply Fixed Code"}
                              </span>
                            </span>
                            <ChevronRight className="h-4 w-4" />
                          </button>
                        )}
                      </>
                    ) : (
                      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] p-6 text-center text-xs text-[var(--text-secondary)]">
                        {streaming
                          ? isKm
                            ? "កំពុងប្រមូលបញ្ហា..."
                            : "Collecting structured findings..."
                          : isKm
                            ? "មិនមានបញ្ហារចនាសម្ព័ន្ធត្រូវបានរាយការណ៍ទេ។ សូមមើលផ្ទាំង ការពន្យល់។"
                            : "No structured issues listed. Check the Full Review tab for details."}
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 2: FULL REVIEW MARKDOWN + TRACE + RAG */}
                {outputTab === "review" && (
                  <div className="space-y-5">
                    {cleanReviewMarkdown ? (
                      <div className="chat-markdown text-sm text-[var(--text-primary)]">
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>
                          {cleanReviewMarkdown}
                        </ReactMarkdown>
                      </div>
                    ) : streaming ? (
                      <div className="flex items-center gap-2 py-6 text-xs text-[var(--text-muted)]">
                        <Loader2 className="h-4 w-4 animate-spin text-violet-500" />
                        <span>{isKm ? "កំពុងសរសេរការវិភាគ..." : "Writing review..."}</span>
                      </div>
                    ) : null}

                    {liveSteps.length > 0 && !streaming && (
                      <details className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] px-3.5 py-2.5 text-xs">
                        <summary className="cursor-pointer font-medium text-[var(--text-secondary)]">
                          {isKm
                            ? `ជំហានដំណើរការ Agent (${liveSteps.length})`
                            : `Agent Pipeline Steps (${liveSteps.length})`}
                        </summary>
                        <div className="mt-2.5 space-y-1.5">
                          {liveSteps.map((st, idx) => (
                            <div
                              key={`${st.step}-${idx}`}
                              className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[11px]"
                            >
                              <span className="inline-flex items-center gap-1.5 text-[var(--text-primary)]">
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                                <span>{st.summary}</span>
                              </span>
                              <span className="font-mono text-[10px] text-[var(--text-muted)]">
                                {st.duration_ms}ms
                              </span>
                            </div>
                          ))}
                        </div>
                      </details>
                    )}

                    {sources.length > 0 && (
                      <details className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] px-3.5 py-2.5 text-xs">
                        <summary className="cursor-pointer font-medium text-[var(--text-secondary)]">
                          {isKm
                            ? `ប្រភព RAG ដែលបានប្រើ (${sources.length})`
                            : `RAG References (${sources.length})`}
                        </summary>
                        <div className="mt-2.5 space-y-2">
                          {sources.map((src, idx) => (
                            <div
                              key={`${src.source}-${src.page}-${idx}`}
                              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5"
                            >
                              <div className="flex items-center justify-between gap-2 font-mono text-[11px] font-medium text-[var(--text-primary)]">
                                <span className="truncate">
                                  [Source {idx + 1}] {src.source} (p.{src.page})
                                </span>
                                {typeof src.score === "number" && (
                                  <span className="shrink-0 text-[10px] text-emerald-600 dark:text-emerald-400">
                                    {Math.round(src.score * 100)}%
                                  </span>
                                )}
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
                  <div className="space-y-3">
                    {fixedCode ? (
                      <div className="overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--bg-sidebar)]">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2">
                          <div className="flex items-center gap-2">
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                              <Wand2 className="h-3.5 w-3.5 text-emerald-500" />
                              <span>{isKm ? "កូដដែលបានកែតម្រូវ" : "Fixed Code"}</span>
                            </span>
                            <span className="rounded-md bg-[var(--bg-hover)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]">
                              {fixedCode.split("\n").length} {isKm ? "បន្ទាត់" : "lines"}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setCompareMode((prev) => !prev)}
                              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                                compareMode
                                  ? "border-violet-500/40 bg-violet-500/12 text-violet-600 dark:text-violet-400"
                                  : "border-[var(--border-subtle)] bg-[var(--bg-main)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                              }`}
                            >
                              <Columns2 className="h-3 w-3" />
                              <span>{isKm ? "ប្រៀបធៀប" : "Compare"}</span>
                            </button>

                            <button
                              type="button"
                              onClick={handleApplyFixed}
                              className="inline-flex items-center gap-1 rounded-lg bg-violet-600 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-violet-500"
                            >
                              {applied ? (
                                <>
                                  <Check className="h-3 w-3" />
                                  <span>{isKm ? "បានដាក់" : "Applied"}</span>
                                </>
                              ) : (
                                <>
                                  <Wand2 className="h-3 w-3" />
                                  <span>{isKm ? "ប្រើកូដនេះ" : "Apply"}</span>
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => void handleCopyFixed()}
                              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-main)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
                            >
                              {copied ? (
                                <>
                                  <Check className="h-3 w-3 text-emerald-500" />
                                  <span>{isKm ? "បានចម្លង" : "Copied"}</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" />
                                  <span>{isKm ? "ចម្លង" : "Copy"}</span>
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={handleDownloadFixed}
                              title={isKm ? "ទាញយកឯកសារកូដ" : "Download fixed code"}
                              className="inline-flex items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-main)] p-1.5 text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                            >
                              <Download className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        {compareMode ? (
                          <div className="grid grid-cols-1 divide-y divide-[var(--border-subtle)] xl:grid-cols-2 xl:divide-x xl:divide-y-0">
                            <div className="min-w-0">
                              <div className="border-b border-[var(--border-subtle)] bg-rose-500/8 px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                                {isKm ? "កូដដើម" : "Original"}
                              </div>
                              <pre className="overflow-x-auto p-3.5 font-mono text-xs leading-relaxed text-[var(--text-secondary)]">
                                <code>{code}</code>
                              </pre>
                            </div>
                            <div className="min-w-0">
                              <div className="border-b border-[var(--border-subtle)] bg-emerald-500/8 px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                                {isKm ? "កូដកែតម្រូវ" : "Fixed"}
                              </div>
                              <pre className="overflow-x-auto p-3.5 font-mono text-xs leading-relaxed text-[var(--text-primary)]">
                                <code>{fixedCode}</code>
                              </pre>
                            </div>
                          </div>
                        ) : (
                          <div className="flex overflow-x-auto p-4 font-mono text-xs leading-6">
                            <div
                              aria-hidden="true"
                              className="mr-4 select-none text-right text-[var(--text-muted)]"
                            >
                              {fixedCode.split("\n").map((_, idx) => (
                                <div key={idx + 1}>{idx + 1}</div>
                              ))}
                            </div>
                            <pre className="flex-1 text-[var(--text-primary)]">
                              <code>{fixedCode}</code>
                            </pre>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] p-6 text-center text-xs text-[var(--text-secondary)]">
                        {streaming
                          ? isKm
                            ? "កំពុងបង្កើតកូដកែតម្រូវ..."
                            : "Generating fixed code..."
                          : isKm
                            ? "មិនទាន់មានកូដកែតម្រូវទេ។"
                            : "No fixed code snippet was produced for this review."}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      </main>

      {/* Slide-Over Drawer for Review History & RAG Codebase Knowledge */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            onClick={() => setDrawerOpen(false)}
            className="fixed inset-0 bg-black/45 backdrop-blur-[1px]"
          />
          <aside className="relative z-10 flex h-full w-88 max-w-full flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-sidebar)] p-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-violet-500" />
                <span className="text-sm font-semibold">
                  {isKm ? "ប្រវត្តិ និងឯកសារ RAG" : "History & RAG Context"}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="rounded-lg p-1 text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* RAG Codebase Indexing Panel */}
            <div className="my-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                  <Database className="h-3.5 w-3.5 text-emerald-500" />
                  <span>{isKm ? "ឃ្លាំងឯកសារ RAG" : "RAG Knowledge"}</span>
                </span>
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
                className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] py-2 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] disabled:opacity-50"
              >
                {indexingCode ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                <span>{isKm ? "បញ្ចូលកូដទៅ RAG" : "Index Code Files into RAG"}</span>
              </button>

              {codeDocs.length > 0 && (
                <div className="mt-2.5 max-h-32 space-y-1 overflow-y-auto">
                  {codeDocs.map((d) => (
                    <div
                      key={d.id}
                      className="flex items-center justify-between gap-2 rounded-lg bg-[var(--bg-main)] px-2.5 py-1.5 text-[11px]"
                    >
                      <span className="truncate font-mono text-[var(--text-secondary)]">
                        {d.filename}
                      </span>
                      <button
                        type="button"
                        disabled={deletingDocId === d.id}
                        onClick={() => void handleDeleteCodeDoc(d.id)}
                        title={isKm ? "លុបឯកសារ" : "Delete indexed file"}
                        className="shrink-0 rounded p-0.5 text-[var(--text-muted)] transition hover:text-rose-500 disabled:opacity-40"
                      >
                        {deletingDocId === d.id ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Trash2 className="h-3 w-3" />
                        )}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Saved Reviews List with PDF Download */}
            <div className="mb-2 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              <span>{isKm ? "ប្រវត្តិត្រួតពិនិត្យ" : "Saved Reviews"}</span>
              <span>{reviews.length}</span>
            </div>

            <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto">
              {reviews.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-10 text-center text-xs text-[var(--text-muted)]">
                  <Gauge className="mb-2 h-6 w-6 opacity-50" />
                  <p>{isKm ? "មិនទាន់មានប្រវត្តិត្រួតពិនិត្យទេ" : "No saved reviews yet."}</p>
                </div>
              ) : (
                reviews.map((rev) => {
                  const isActive = activeReview?.id === rev.id;
                  const scoreCls = scoreColorClasses(rev.overall_score);
                  return (
                    <div
                      key={rev.id}
                      onClick={() => handleSelectReview(rev)}
                      className={`group flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-xs transition ${
                        isActive
                          ? "border-violet-500/40 bg-violet-500/10"
                          : "border-transparent bg-[var(--bg-surface)]/70 hover:border-[var(--border-subtle)] hover:bg-[var(--bg-surface)]"
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-medium text-[var(--text-primary)]">
                          {rev.title}
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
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
                          title={isKm ? "ទាញយករបាយការណ៍ PDF" : "Download PDF report"}
                          className="rounded-lg p-1 text-[var(--text-muted)] transition hover:bg-emerald-500/12 hover:text-emerald-500 disabled:opacity-40"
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
                          className="rounded-lg p-1 text-[var(--text-muted)] transition hover:bg-rose-500/12 hover:text-rose-500 sm:opacity-0 sm:group-hover:opacity-100"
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
