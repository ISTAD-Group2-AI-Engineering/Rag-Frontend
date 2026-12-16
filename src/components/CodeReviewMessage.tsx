"use client";

import React, { useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Check, Copy, Wand2 } from "lucide-react";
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

function severityStyle(sev: FindingSeverity | string, isKm: boolean) {
  switch (sev) {
    case "critical":
      return {
        label: isKm ? "ធ្ងន់ធ្ងរខ្លាំង" : "Critical",
        border: "border-l-rose-500",
        badge: "border-rose-500/25 bg-rose-500/12 text-rose-600 dark:text-rose-400",
        dot: "bg-rose-500",
      };
    case "high":
      return {
        label: isKm ? "ខ្ពស់" : "High",
        border: "border-l-orange-500",
        badge: "border-orange-500/25 bg-orange-500/12 text-orange-600 dark:text-orange-400",
        dot: "bg-orange-500",
      };
    case "medium":
      return {
        label: isKm ? "មធ្យម" : "Medium",
        border: "border-l-amber-500",
        badge: "border-amber-500/25 bg-amber-500/12 text-amber-600 dark:text-amber-400",
        dot: "bg-amber-500",
      };
    case "low":
      return {
        label: isKm ? "ទាប" : "Low",
        border: "border-l-sky-500",
        badge: "border-sky-500/25 bg-sky-500/12 text-sky-600 dark:text-sky-400",
        dot: "bg-sky-500",
      };
    default:
      return {
        label: isKm ? "ព័ត៌មាន" : "Info",
        border: "border-l-zinc-400",
        badge: "border-[var(--border-subtle)] bg-[var(--bg-hover)] text-[var(--text-secondary)]",
        dot: "bg-zinc-400",
      };
  }
}

function MiniScoreRing({ score }: { score: number }) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const radius = 16;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;
  const strokeCls =
    clamped >= 80
      ? "stroke-emerald-500"
      : clamped >= 50
        ? "stroke-amber-500"
        : "stroke-rose-500";
  const textCls =
    clamped >= 80
      ? "text-emerald-600 dark:text-emerald-400"
      : clamped >= 50
        ? "text-amber-600 dark:text-amber-400"
        : "text-rose-600 dark:text-rose-400";

  return (
    <div className="relative flex h-11 w-11 shrink-0 items-center justify-center">
      <svg className="-rotate-90 h-11 w-11" viewBox="0 0 40 40" aria-hidden="true">
        <circle
          cx="20"
          cy="20"
          r={radius}
          fill="none"
          strokeWidth="3.5"
          className="stroke-[var(--border-subtle)]"
        />
        <circle
          cx="20"
          cy="20"
          r={radius}
          fill="none"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className={strokeCls}
        />
      </svg>
      <span className={`absolute font-mono text-[11px] font-bold ${textCls}`}>{clamped}</span>
    </div>
  );
}

export function CodeReviewMessage({ content, isStreaming }: CodeReviewMessageProps) {
  const { t, language } = useAppSettings();
  const isKm = language === "km";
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

  const severityCounts = useMemo(() => {
    const counts = { critical: 0, high: 0, medium: 0, low: 0 };
    for (const f of findings) {
      if (f.severity in counts) {
        counts[f.severity as keyof typeof counts] += 1;
      }
    }
    return counts;
  }, [findings]);

  const fixedCode = useMemo(() => {
    if (isStreaming) return "";
    if (
      typeof parsed?.patched_code === "string" &&
      parsed.patched_code.trim() &&
      !isPlaceholderPatch(parsed.patched_code)
    ) {
      return parsed.patched_code.trim();
    }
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
        className: "border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400",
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
      {/* Compact Score & Verdict Summary Card */}
      {(verdictInfo || score !== null) && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-3">
          {score !== null && <MiniScoreRing score={score} />}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              {verdictInfo && (
                <span
                  className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${verdictInfo.className}`}
                >
                  {verdictInfo.label}
                </span>
              )}
              {(
                [
                  ["critical", severityCounts.critical],
                  ["high", severityCounts.high],
                  ["medium", severityCounts.medium],
                  ["low", severityCounts.low],
                ] as const
              ).map(([sev, count]) => {
                if (count === 0) return null;
                const st = severityStyle(sev, isKm);
                return (
                  <span
                    key={sev}
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold ${st.badge}`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} />
                    <span>
                      {count} {st.label}
                    </span>
                  </span>
                );
              })}
            </div>
            {parsed?.summary && (
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                {parsed.summary}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Structured Findings List */}
      {findings.length > 0 && (
        <div className="space-y-2">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            {t.issuesFoundLabel} ({findings.length})
          </div>
          {findings.map((f, idx) => {
            const st = severityStyle(f.severity, isKm);
            return (
              <div
                key={`${f.file || "code"}-${f.line ?? "x"}-${idx}`}
                className={`rounded-xl border border-[var(--border-subtle)] border-l-[3px] ${st.border} bg-[var(--bg-surface)] px-3.5 py-2.5 text-xs`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${st.badge}`}
                    >
                      {st.label}
                    </span>
                    <span className="font-semibold text-[var(--text-primary)]">{f.title}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {f.category && (
                      <span className="rounded-md bg-[var(--bg-hover)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                        {t.categoryLabels[f.category.toLowerCase()] || f.category}
                      </span>
                    )}
                    {(f.file || f.line) && (
                      <span className="rounded-md bg-[var(--bg-main)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                        {f.file ? f.file : ""}
                        {f.file && f.line ? " · " : ""}
                        {f.line ? t.lineLabel(f.line) : ""}
                      </span>
                    )}
                  </div>
                </div>
                {f.description && (
                  <p className="mt-1.5 leading-relaxed text-[var(--text-secondary)]">
                    {f.description}
                  </p>
                )}
                {f.suggestion && (
                  <div className="mt-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-main)] px-2.5 py-1.5 text-[11px] leading-relaxed text-[var(--text-primary)]">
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
      )}

      {/* Clean Streamed Markdown Review */}
      {cleanMarkdown && (
        <div className="chat-markdown text-[15px] text-[var(--text-primary)]">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{cleanMarkdown}</ReactMarkdown>
        </div>
      )}

      {/* Dedicated Line-Numbered Fixed Code Card */}
      {fixedCode && (
        <div className="overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--bg-sidebar)]">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
              <Wand2 className="h-3.5 w-3.5 text-emerald-500" />
              <span>{t.fixedCodeLabel}</span>
              <span className="rounded-md bg-[var(--bg-hover)] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[var(--text-secondary)]">
                {fixedCode.split("\n").length} {isKm ? "បន្ទាត់" : "lines"}
              </span>
            </span>
            <button
              type="button"
              onClick={() => void handleCopyFixed()}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-main)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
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
        </div>
      )}
    </div>
  );
}
