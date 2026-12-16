"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Code2,
  Copy,
  History,
  Loader2,
  Moon,
  Play,
  Sparkles,
  Square,
  Sun,
  Trash2,
  Upload,
  Wand2,
  X,
} from "lucide-react";
import { useAppSettings } from "@/context/AppSettingsContext";
import type { DocumentItem, SourceItem } from "@/lib/types";
import {
  codeReviewerApi,
  type AgentCapabilities,
  type CodeReviewRecord,
  type FindingSeverity,
  type ReviewFinding,
} from "@/lib/codeReviewerApi";

const SAMPLE_CODE = `import sqlite3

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
`;

/** Hide trailing ```json ... metadata block cleanly during live streaming */
function stripTrailingJsonBlock(md: string): string {
  const idx = md.lastIndexOf("```json");
  if (idx !== -1) {
    return md.slice(0, idx).trim();
  }
  return md.trim();
}

/** Extract the last non-json fenced code block as a fallback fixed-code snippet */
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

/** Remove duplicate trailing code block from review prose when displayed in the dedicated Fixed Code card */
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

function severityDotClass(sev: FindingSeverity | string): string {
  switch (sev) {
    case "critical":
      return "bg-red-500";
    case "high":
      return "bg-orange-400";
    case "medium":
      return "bg-amber-400";
    case "low":
      return "bg-sky-400";
    default:
      return "bg-[var(--text-muted)]";
  }
}

function verdictPill(verdict: string, isKm: boolean): { label: string; className: string } {
  if (verdict === "approve") {
    return {
      label: isKm ? "ល្អប្រសើរ" : "Looks Good",
      className: "border-emerald-500/30 bg-emerald-500/10 text-emerald-400",
    };
  }
  if (verdict === "request_changes") {
    return {
      label: isKm ? "ត្រូវកែតម្រូវ" : "Changes Needed",
      className: "border-red-500/30 bg-red-500/10 text-red-400",
    };
  }
  return {
    label: isKm ? "មានការណែនាំ" : "Suggestions",
    className: "border-amber-500/30 bg-amber-500/10 text-amber-400",
  };
}

export function CodeReviewerWorkspace() {
  const { theme, toggleTheme, language, setLanguage } = useAppSettings();
  const isKm = language === "km";

  // Backend capabilities & saved history
  const [capabilities, setCapabilities] = useState<AgentCapabilities | null>(null);
  const [reviews, setReviews] = useState<CodeReviewRecord[]>([]);
  const [codeDocs, setCodeDocs] = useState<DocumentItem[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Code editor state
  const [filename, setFilename] = useState("orders_service.py");
  const [code, setCode] = useState(SAMPLE_CODE);
  const [note, setNote] = useState("");
  const [selectedModel, setSelectedModel] = useState("");

  // Review state
  const [activeReview, setActiveReview] = useState<CodeReviewRecord | null>(null);
  const [streaming, setStreaming] = useState(false);
  const [streamMarkdown, setStreamMarkdown] = useState("");
  const [liveSources, setLiveSources] = useState<SourceItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [applied, setApplied] = useState(false);
  const [indexingCode, setIndexingCode] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const fileLoadRef = useRef<HTMLInputElement | null>(null);
  const ragUploadRef = useRef<HTMLInputElement | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [caps, history, docs] = await Promise.all([
        codeReviewerApi.capabilities(),
        codeReviewerApi.listReviews(25),
        codeReviewerApi.listCodebaseDocuments(),
      ]);
      setCapabilities(caps);
      setReviews(history);
      setCodeDocs(docs);
    } catch {
      // keep UI clean; errors show only on review action
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const modelChoices = useMemo(() => {
    const installed = capabilities?.providers.ollama.installed_models ?? [];
    const list = [...installed];
    const claudeModel = capabilities?.providers.anthropic.default_model;
    if (capabilities?.providers.anthropic.configured && claudeModel && !list.includes(claudeModel)) {
      list.unshift(claudeModel);
    }
    return list;
  }, [capabilities]);

  const lineCount = useMemo(() => Math.max(1, code.split("\n").length), [code]);

  const handleLoadLocalFile = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    setFilename(file.name);
    setCode(text);
    setError(null);
    if (fileLoadRef.current) fileLoadRef.current.value = "";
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

  const handleStop = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming(false);
  };

  const handleReview = async () => {
    if (!code.trim()) {
      setError(isKm ? "សូមបញ្ចូលកូដជាមុនសិន។" : "Please paste your code first.");
      return;
    }

    setError(null);
    setActiveReview(null);
    setStreamMarkdown("");
    setLiveSources([]);
    setApplied(false);

    const controller = new AbortController();
    abortRef.current = controller;
    setStreaming(true);

    try {
      await codeReviewerApi.streamReview(
        {
          code,
          filename: filename.trim() || "code.py",
          instructions: note.trim(),
          language,
          provider: selectedModel.toLowerCase().startsWith("claude") ? "anthropic" : "auto",
          model: selectedModel || undefined,
          include_rag: true,
          include_static_analysis: true,
          save_to_conversation: true,
        },
        {
          onMeta: (meta) => setLiveSources(meta.sources || []),
          onToken: (token) => setStreamMarkdown((prev) => prev + token),
          onDone: (review) => {
            setActiveReview(review);
            setStreamMarkdown(review.review_markdown);
            setLiveSources(review.sources || []);
            setReviews((prev) => [review, ...prev.filter((r) => r.id !== review.id)]);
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

  const handleSelectReview = (review: CodeReviewRecord) => {
    setActiveReview(review);
    setStreamMarkdown(review.review_markdown);
    setLiveSources(review.sources || []);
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

  const handleCopyFixed = async () => {
    if (!fixedCode) return;
    await navigator.clipboard.writeText(fixedCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleApplyFixed = () => {
    if (!fixedCode) return;
    setCode(fixedCode);
    setApplied(true);
    setTimeout(() => setApplied(false), 2000);
  };

  return (
    <div className="flex h-screen w-full flex-col bg-[var(--bg-main)] text-[var(--text-primary)]">
      {/* Minimal Header */}
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-[var(--border-subtle)] px-4 sm:px-6">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{isKm ? "ជជែក RAG" : "Chat"}</span>
          </Link>

          <span className="h-4 w-px bg-[var(--border-subtle)]" />

          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[var(--accent-bg)] text-[var(--accent-fg)]">
              <Code2 className="h-3.5 w-3.5" />
            </span>
            <span className="text-sm font-semibold tracking-tight">
              {isKm ? "ត្រួតពិនិត្យកូដ" : "Code Reviewer"}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {modelChoices.length > 0 && (
            <select
              value={selectedModel}
              onChange={(e) => setSelectedModel(e.target.value)}
              aria-label="Model"
              className="hidden h-8 max-w-44 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--border-strong)] sm:block"
            >
              <option value="">
                {capabilities?.default_model || (isKm ? "ម៉ូដែលលំនាំដើម" : "Default model")}
              </option>
              {modelChoices.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
          >
            <History className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{isKm ? "ប្រវត្តិ" : "History"}</span>
          </button>

          <div className="flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5 text-[11px] font-medium">
            <button
              type="button"
              onClick={() => setLanguage("en")}
              className={`rounded-md px-2 py-1 transition ${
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
              className={`rounded-md px-2 py-1 transition ${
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
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
          >
            {theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>
        </div>
      </header>

      {/* Main Clean 2-Column Workspace */}
      <main className="mx-auto grid min-h-0 w-full max-w-[1440px] flex-1 grid-cols-1 gap-6 p-4 sm:p-6 lg:grid-cols-2">
        {/* LEFT: Clean Code Editor */}
        <section className="flex min-h-0 flex-col rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          {/* File bar */}
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-2.5">
            <input
              type="text"
              value={filename}
              onChange={(e) => setFilename(e.target.value)}
              aria-label="Filename"
              placeholder="filename.py"
              className="w-48 bg-transparent font-mono text-xs font-medium text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
            />
            <div className="flex items-center gap-2">
              <input
                ref={fileLoadRef}
                type="file"
                className="hidden"
                onChange={(e) => void handleLoadLocalFile(e.target.files?.[0])}
              />
              <button
                type="button"
                onClick={() => fileLoadRef.current?.click()}
                className="flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>{isKm ? "បើកឯកសារ" : "Upload"}</span>
              </button>
              {code.trim() && (
                <button
                  type="button"
                  onClick={() => setCode("")}
                  className="rounded-lg px-2 py-1 text-xs text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                >
                  {isKm ? "សម្អាត" : "Clear"}
                </button>
              )}
            </div>
          </div>

          {/* Code Area with Line Numbers */}
          <div className="flex min-h-0 flex-1 overflow-hidden bg-[var(--bg-sidebar)]/50">
            <div
              aria-hidden="true"
              className="select-none overflow-hidden border-r border-[var(--border-subtle)] px-3 py-4 text-right font-mono text-xs leading-6 text-[var(--text-muted)]"
            >
              {Array.from({ length: lineCount }, (_, i) => (
                <div key={i + 1}>{i + 1}</div>
              ))}
            </div>
            <textarea
              value={code}
              onChange={(e) => setCode(e.target.value)}
              spellCheck={false}
              placeholder={isKm ? "បិទភ្ជាប់កូដរបស់អ្នកនៅទីនេះ..." : "Paste your code here..."}
              className="min-h-[300px] flex-1 resize-none bg-transparent p-4 font-mono text-xs leading-6 text-[var(--text-primary)] outline-none"
            />
          </div>

          {/* Bottom Bar: Optional note + Single Primary Action */}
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
                  ? "កំណត់ចំណាំ (ជម្រើស)..."
                  : "Optional note (e.g., focus on security or performance)..."
              }
              className="min-w-0 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] px-3.5 py-2 text-xs text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--border-strong)]"
            />

            {streaming ? (
              <button
                type="button"
                onClick={handleStop}
                className="flex shrink-0 items-center gap-1.5 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2 text-xs font-semibold text-red-400 transition hover:bg-red-500/20"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                <span>{isKm ? "បញ្ឈប់" : "Stop"}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleReview()}
                className="flex shrink-0 items-center gap-1.5 rounded-xl bg-[var(--accent-bg)] px-4 py-2 text-xs font-semibold text-[var(--accent-fg)] transition hover:opacity-90"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>{isKm ? "ត្រួតពិនិត្យកូដ" : "Review Code"}</span>
              </button>
            )}
          </div>
        </section>

        {/* RIGHT: Clean Review + Fixed Code at the End */}
        <section className="flex min-h-0 flex-col rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          {/* Output Header */}
          <div className="flex h-[45px] shrink-0 items-center justify-between border-b border-[var(--border-subtle)] px-5">
            <span className="text-xs font-semibold text-[var(--text-secondary)]">
              {isKm ? "លទ្ធផលត្រួតពិនិត្យ" : "Review"}
            </span>

            {streaming ? (
              <span className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>{isKm ? "កំពុងវិភាគ..." : "Reviewing..."}</span>
              </span>
            ) : activeReview ? (
              <div className="flex items-center gap-2 text-xs">
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                    verdictPill(activeReview.verdict, isKm).className
                  }`}
                >
                  {verdictPill(activeReview.verdict, isKm).label}
                </span>
                <span className="font-mono text-xs font-semibold text-[var(--text-primary)]">
                  {activeReview.overall_score}/100
                </span>
              </div>
            ) : null}
          </div>

          {/* Scrollable Review + Fixed Code Body */}
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
            {error && (
              <div className="mb-4 flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-400">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {!cleanReviewMarkdown && !fixedCode && !streaming ? (
              <div className="flex h-full flex-col items-center justify-center py-16 text-center">
                <Sparkles className="mb-3 h-7 w-7 text-[var(--text-muted)]" />
                <p className="text-sm font-medium text-[var(--text-primary)]">
                  {isKm ? "រួចរាល់សម្រាប់ត្រួតពិនិត្យកូដ" : "Ready to review"}
                </p>
                <p className="mt-1 max-w-xs text-xs text-[var(--text-muted)]">
                  {isKm
                    ? "បិទភ្ជាប់កូដរបស់អ្នកខាងឆ្វេង រួចចុច ត្រួតពិនិត្យកូដ។ កូដដែលបានកែតម្រូវនឹងបង្ហាញនៅខាងក្រោម។"
                    : "Paste your code on the left and click Review Code. Issues and the fixed code will appear here."}
                </p>
              </div>
            ) : (
              <div className="space-y-6">
                {/* 1. Concise Issues Summary (if structured findings exist) */}
                {findings.length > 0 && (
                  <div className="space-y-2">
                    {findings.map((f, idx) => (
                      <div
                        key={`${f.file}-${f.line}-${idx}`}
                        className="flex items-start gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] px-3.5 py-2.5 text-xs"
                      >
                        <span
                          className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${severityDotClass(
                            f.severity,
                          )}`}
                          title={f.severity}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-[var(--text-primary)]">
                              {f.title}
                            </span>
                            {f.line && (
                              <span className="font-mono text-[11px] text-[var(--text-muted)]">
                                {isKm ? `បន្ទាត់ ${f.line}` : `line ${f.line}`}
                              </span>
                            )}
                          </div>
                          {f.suggestion && (
                            <p className="mt-0.5 text-[var(--text-secondary)]">{f.suggestion}</p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* 2. Clean Streamed Markdown Review */}
                {cleanReviewMarkdown && (
                  <div className="chat-markdown text-sm">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                      {cleanReviewMarkdown}
                    </ReactMarkdown>
                  </div>
                )}

                {/* 3. Fixed Code — Always Shown Cleanly at the End */}
                {fixedCode && (
                  <div className="overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--bg-sidebar)]">
                    <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-3.5 py-2">
                      <span className="text-xs font-semibold text-[var(--text-primary)]">
                        {isKm ? "កូដដែលបានកែតម្រូវ" : "Fixed Code"}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={handleApplyFixed}
                          className="flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
                        >
                          {applied ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-400" />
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
                          className="flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
                        >
                          {copied ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-400" />
                              <span>{isKm ? "បានចម្លង" : "Copied"}</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              <span>{isKm ? "ចម្លង" : "Copy"}</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                    <pre className="overflow-x-auto p-4 font-mono text-xs leading-relaxed text-[var(--text-primary)]">
                      <code>{fixedCode}</code>
                    </pre>
                  </div>
                )}

                {/* 4. Subtle Collapsible RAG Sources (only when RAG matched) */}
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
          </div>
        </section>
      </main>

      {/* Slide-Over Drawer for History & RAG Codebase Files (keeps main UI ultra-clean) */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            onClick={() => setDrawerOpen(false)}
            className="fixed inset-0 bg-black/40 backdrop-blur-[1px]"
          />
          <aside className="relative z-10 flex h-full w-80 max-w-full flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-sidebar)] p-4">
            <div className="flex items-center justify-between pb-3">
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

            {/* Optional RAG Codebase Upload */}
            <div className="mb-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
              <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                <span>
                  RAG: {capabilities?.rag.indexed_pdf_docs ?? 0} PDF ·{" "}
                  {capabilities?.rag.indexed_code_files ?? 0} Code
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
                className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-main)] py-1.5 text-xs font-medium transition hover:bg-[var(--bg-hover)] disabled:opacity-50"
              >
                {indexingCode ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                <span>{isKm ? "បញ្ចូលកូដទៅ RAG" : "Add Code Files to RAG"}</span>
              </button>
              {codeDocs.length > 0 && (
                <div className="mt-2 max-h-24 space-y-1 overflow-y-auto">
                  {codeDocs.map((d) => (
                    <div
                      key={d.id}
                      className="truncate font-mono text-[11px] text-[var(--text-muted)]"
                    >
                      {d.filename}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Saved Reviews List */}
            <div className="min-h-0 flex-1 space-y-1 overflow-y-auto">
              {reviews.length === 0 ? (
                <p className="py-8 text-center text-xs text-[var(--text-muted)]">
                  {isKm ? "មិនទាន់មានប្រវត្តិទេ" : "No reviews yet."}
                </p>
              ) : (
                reviews.map((rev) => (
                  <div
                    key={rev.id}
                    onClick={() => handleSelectReview(rev)}
                    className="group flex cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs transition hover:bg-[var(--bg-hover)]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium text-[var(--text-primary)]">
                        {rev.title}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        {rev.overall_score}/100 · {rev.findings.length}{" "}
                        {isKm ? "បញ្ហា" : "issues"}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => void handleDeleteReview(rev.id, e)}
                      className="rounded p-1 text-[var(--text-muted)] opacity-0 transition group-hover:opacity-100 hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
