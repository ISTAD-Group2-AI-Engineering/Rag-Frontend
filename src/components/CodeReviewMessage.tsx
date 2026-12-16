"use client";

import React, { useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Check, Code2, Copy } from "lucide-react";
import { useAppSettings } from "@/context/AppSettingsContext";
import type { FindingSeverity, ReviewFinding } from "@/lib/codeReviewerApi";

interface ParsedReviewPayload {
  verdict?: string;
  overall_score?: number;
  summary?: string;
  findings?: ReviewFinding[];
  patched_code?: string;
}

interface CodeReviewMessageProps {
  content: string;
  isStreaming: boolean;
}

function stripTrailingJsonBlock(md: string): string {
  const idx = md.lastIndexOf("```json");
  if (idx !== -1) {
    return md.slice(0, idx).trim();
  }
  return md.trim();
}

function parseTrailingReviewJson(md: string): ParsedReviewPayload | null {
  const regex = /```json\s*([\s\S]*?)```/gi;
  let lastJson = "";
  let match: RegExpExecArray | null;
  while ((match = regex.exec(md)) !== null) {
    lastJson = match[1].trim();
  }
  if (!lastJson) return null;
  try {
    const parsed = JSON.parse(lastJson);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as ParsedReviewPayload;
    }
  } catch {
    // Incomplete or malformed JSON block; fall back gracefully to markdown
  }
  return null;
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

export function CodeReviewMessage({ content, isStreaming }: CodeReviewMessageProps) {
  const { t } = useAppSettings();
  const [copiedFixed, setCopiedFixed] = useState(false);

  const parsed = useMemo(() => {
    if (isStreaming) return null;
    return parseTrailingReviewJson(content);
  }, [content, isStreaming]);

  const findings = useMemo<ReviewFinding[]>(() => {
    if (!parsed?.findings || !Array.isArray(parsed.findings)) return [];
    return parsed.findings.filter(
      (f): f is ReviewFinding => Boolean(f && typeof f === "object" && f.title),
    );
  }, [parsed]);

  const fixedCode = useMemo(() => {
    if (isStreaming) return "";
    if (typeof parsed?.patched_code === "string" && parsed.patched_code.trim()) {
      return parsed.patched_code.trim();
    }
    // Only extract a dedicated Fixed Code card if structured JSON or an explicit Fixed Code heading exists
    const hasFixedHeading =
      /#{1,3}\s*(?:Fixed Code|Suggested Fix|Improved Code|Corrected Code|កូដដែលបានកែតម្រូវ)/i.test(
        content,
      );
    if (parsed || hasFixedHeading) {
      return extractFallbackCodeBlock(content);
    }
    return "";
  }, [content, isStreaming, parsed]);

  const cleanMarkdown = useMemo(() => {
    if (!content) return "";
    return fixedCode
      ? stripDuplicateFixedCodeSection(content, fixedCode)
      : stripTrailingJsonBlock(content);
  }, [content, fixedCode]);

  const verdictInfo = useMemo(() => {
    if (!parsed?.verdict) return null;
    if (parsed.verdict === "approve") {
      return {
        label: t.verdictApprove,
        className: "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
      };
    }
    if (parsed.verdict === "request_changes") {
      return {
        label: t.verdictChangesNeeded,
        className: "border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400",
      };
    }
    return {
      label: t.verdictSuggestions,
      className: "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400",
    };
  }, [parsed, t.verdictApprove, t.verdictChangesNeeded, t.verdictSuggestions]);

  const score =
    typeof parsed?.overall_score === "number" && Number.isFinite(parsed.overall_score)
      ? Math.max(0, Math.min(100, Math.round(parsed.overall_score)))
      : null;

  const handleCopyFixed = async () => {
    if (!fixedCode) return;
    try {
      await navigator.clipboard.writeText(fixedCode);
      setCopiedFixed(true);
      setTimeout(() => setCopiedFixed(false), 1800);
    } catch {
      // clipboard blocked
    }
  };

  return (
    <div className="space-y-4">
      {/* Structured verdict & score banner (when available) */}
      {(verdictInfo || score !== null) && (
        <div className="flex flex-wrap items-center gap-2">
          {verdictInfo && (
            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${verdictInfo.className}`}
            >
              {verdictInfo.label}
            </span>
          )}
          {score !== null && (
            <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--text-primary)]">
              {score}/100
            </span>
          )}
        </div>
      )}

      {/* Structured findings list */}
      {findings.length > 0 && (
        <div className="space-y-2">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            {t.issuesFoundLabel} ({findings.length})
          </div>
          {findings.map((f, idx) => (
            <div
              key={`${f.file || "code"}-${f.line ?? "x"}-${idx}`}
              className="flex items-start gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-xs"
            >
              <span
                className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${severityDotClass(f.severity)}`}
                title={f.severity}
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-[var(--text-primary)]">{f.title}</span>
                  {(f.file || f.line) && (
                    <span className="font-mono text-[11px] text-[var(--text-muted)]">
                      {f.file ? f.file : ""}
                      {f.file && f.line ? " · " : ""}
                      {f.line ? t.lineLabel(f.line) : ""}
                    </span>
                  )}
                  {f.category && (
                    <span className="rounded-md bg-[var(--bg-hover)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                      {t.categoryLabels[f.category.toLowerCase()] || f.category}
                    </span>
                  )}
                </div>
                {f.suggestion && (
                  <p className="mt-1 leading-relaxed text-[var(--text-secondary)]">
                    {f.suggestion}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Clean streamed Markdown review */}
      {cleanMarkdown && (
        <div className="chat-markdown text-[15px] text-[var(--text-primary)]">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{cleanMarkdown}</ReactMarkdown>
        </div>
      )}

      {/* Dedicated Fixed Code card at the end */}
      {fixedCode && (
        <div className="overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--bg-sidebar)]">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-3.5 py-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
              <Code2 className="h-3.5 w-3.5 text-violet-500" />
              <span>{t.fixedCodeLabel}</span>
            </span>
            <button
              type="button"
              onClick={() => void handleCopyFixed()}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
            >
              {copiedFixed ? (
                <>
                  <Check className="h-3 w-3 text-emerald-500" />
                  <span>{t.copied}</span>
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" />
                  <span>{t.copy}</span>
                </>
              )}
            </button>
          </div>
          <pre className="overflow-x-auto p-4 font-mono text-xs leading-relaxed text-[var(--text-primary)]">
            <code>{fixedCode}</code>
          </pre>
        </div>
      )}
    </div>
  );
}
