"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlignLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  FileText,
  Folder,
  Loader2,
  MessageSquarePlus,
  Presentation,
  Search,
  X,
} from "lucide-react";
import { useAppSettings } from "@/context/AppSettingsContext";
import { api } from "@/lib/api";
import type { DocumentContent, DocumentItem } from "@/lib/types";

interface DocumentPreviewModalProps {
  doc: DocumentItem | null;
  siblingDocs?: DocumentItem[];
  onSelectDoc: (doc: DocumentItem) => void;
  onClose: () => void;
  onAskWithDocs: (docIds: number[]) => void;
}

function highlightMatches(text: string, query: string): React.ReactNode {
  const q = query.trim();
  if (!q) return text;
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const parts = text.split(new RegExp(`(${escaped})`, "gi"));
  return parts.map((part, i) =>
    part.toLowerCase() === q.toLowerCase() ? (
      <mark
        key={i}
        className="rounded bg-amber-400/35 px-0.5 text-[var(--text-primary)]"
      >
        {part}
      </mark>
    ) : (
      part
    ),
  );
}

export function DocumentPreviewModal({
  doc,
  siblingDocs = [],
  onSelectDoc,
  onClose,
  onAskWithDocs,
}: DocumentPreviewModalProps) {
  const { t } = useAppSettings();
  const [content, setContent] = useState<DocumentContent | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"slides" | "text">("text");
  const [currentSlide, setCurrentSlide] = useState(1);
  const [search, setSearch] = useState("");
  const [selectedPage, setSelectedPage] = useState<number | "all">("all");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    if (!doc) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setContent(null);
    setSearch("");
    setSelectedPage("all");
    setCurrentSlide(1);

    api
      .getDocumentContent(doc.id)
      .then((res) => {
        if (!cancelled) {
          setContent(res);
          // Default to visual Slide view for landscape PDF slide decks when PDF file exists
          setViewMode(res.is_slide && res.has_pdf_file ? "slides" : "text");
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : t.noTextAvailable);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [doc, t.noTextAvailable]);

  const totalSlides = Math.max(content?.page_count || 0, content?.pages.length || 0);

  useEffect(() => {
    if (!doc) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      } else if (viewMode === "slides" && totalSlides > 1) {
        if (e.key === "ArrowLeft") {
          setCurrentSlide((prev) => Math.max(1, prev - 1));
        } else if (e.key === "ArrowRight") {
          setCurrentSlide((prev) => Math.min(totalSlides, prev + 1));
        }
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [doc, onClose, viewMode, totalSlides]);

  const visiblePages = useMemo(() => {
    if (!content) return [];
    const q = search.trim().toLowerCase();
    return content.pages.filter((p) => {
      if (selectedPage !== "all" && p.page !== selectedPage) return false;
      if (q && !p.text.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [content, search, selectedPage]);

  const currentSlideText = useMemo(() => {
    if (!content) return "";
    return content.pages.find((p) => p.page === currentSlide)?.text ?? "";
  }, [content, currentSlide]);

  if (!doc) return null;

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1500);
    } catch {
      // ignore
    }
  };

  const fullText = content
    ? content.pages.map((p) => `--- ${t.pageLabel(p.page)} ---\n${p.text}`).join("\n\n")
    : "";

  const canRenderSlides = Boolean(content?.has_pdf_file && totalSlides > 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 backdrop-blur-sm sm:p-5"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={doc.filename}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl"
      >
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
          <div className="flex min-w-0 items-start gap-3">
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-500">
              {content?.is_slide ? (
                <Presentation className="h-4.5 w-4.5" />
              ) : (
                <FileText className="h-4.5 w-4.5" />
              )}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  className="truncate text-base font-semibold text-[var(--text-primary)]"
                  title={doc.filename}
                >
                  {doc.filename}
                </h2>
                {content?.is_slide && (
                  <span className="rounded-full bg-sky-500/12 px-2 py-0.5 text-[11px] font-medium text-sky-600 dark:text-sky-400">
                    {t.slideDeckBadge}
                  </span>
                )}
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                {doc.folder_name && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-[var(--bg-hover)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                    <Folder className="h-3 w-3 text-amber-500" />
                    {doc.folder_name}
                  </span>
                )}
                <span>
                  {doc.page_count} {t.pages} · {doc.chunk_count} {t.chunks}
                </span>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {/* Slides / Text mode toggle */}
            {canRenderSlides && (
              <div className="flex items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] p-0.5 text-xs font-medium">
                <button
                  type="button"
                  onClick={() => setViewMode("slides")}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 transition ${
                    viewMode === "slides"
                      ? "bg-[var(--accent-bg)] text-[var(--accent-fg)]"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <Presentation className="h-3.5 w-3.5" />
                  <span>{t.slideView}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("text")}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 transition ${
                    viewMode === "text"
                      ? "bg-[var(--accent-bg)] text-[var(--accent-fg)]"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <AlignLeft className="h-3.5 w-3.5" />
                  <span>{t.textView}</span>
                </button>
              </div>
            )}

            {fullText && (
              <button
                type="button"
                onClick={() => void handleCopy("all", fullText)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
              >
                {copiedKey === "all" ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                    <span>{t.copied}</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">{t.copyAll}</span>
                  </>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                onClose();
                onAskWithDocs([doc.id]);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-fg)] transition hover:opacity-85"
            >
              <MessageSquarePlus className="h-3.5 w-3.5" />
              <span>{t.askInChat}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              className="rounded-lg p-1.5 text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Folder sibling switcher when viewing a file inside a folder */}
        {siblingDocs.length > 1 && (
          <div className="flex items-center gap-1.5 overflow-x-auto border-b border-[var(--border-subtle)] bg-[var(--bg-main)]/60 px-5 py-2">
            {siblingDocs.map((sib) => {
              const active = sib.id === doc.id;
              return (
                <button
                  key={sib.id}
                  type="button"
                  onClick={() => onSelectDoc(sib)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                    active
                      ? "bg-[var(--accent-bg)] text-[var(--accent-fg)]"
                      : "bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <FileText className="h-3 w-3" />
                  <span className="max-w-[180px] truncate">{sib.filename}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Toolbar for Text View */}
        {viewMode === "text" && content && content.pages.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-b border-[var(--border-subtle)] px-5 py-2.5">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.searchInDocPlaceholder}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] py-1.5 pr-3 pl-8.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--border-strong)]"
              />
            </div>

            <select
              value={selectedPage === "all" ? "all" : String(selectedPage)}
              onChange={(e) =>
                setSelectedPage(e.target.value === "all" ? "all" : Number(e.target.value))
              }
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] outline-none focus:border-[var(--border-strong)]"
            >
              <option value="all">
                {t.allPages} ({content.pages.length})
              </option>
              {content.pages.map((p) => (
                <option key={p.page} value={p.page}>
                  {t.pageLabel(p.page)}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {loading ? (
            <div className="flex h-full flex-col items-center justify-center gap-2.5 text-sm text-[var(--text-secondary)]">
              <Loader2 className="h-6 w-6 animate-spin text-emerald-500" />
              <span>{t.loadingText}</span>
            </div>
          ) : error ? (
            <div className="flex h-full items-center justify-center text-center text-sm text-rose-500">
              {error}
            </div>
          ) : !content ? (
            <div className="flex h-full items-center justify-center text-center text-sm text-[var(--text-secondary)]">
              {t.noTextAvailable}
            </div>
          ) : viewMode === "slides" && canRenderSlides ? (
            <div className="mx-auto flex max-w-4xl flex-col gap-4">
              {/* Slide Controls */}
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={currentSlide <= 1}
                  onClick={() => setCurrentSlide((s) => Math.max(1, s - 1))}
                  title={t.prevSlide}
                  className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)] disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span className="hidden sm:inline">{t.prevSlide}</span>
                </button>

                <span className="text-xs font-semibold text-[var(--text-primary)]">
                  {t.slideLabel(currentSlide, totalSlides)}
                </span>

                <button
                  type="button"
                  disabled={currentSlide >= totalSlides}
                  onClick={() => setCurrentSlide((s) => Math.min(totalSlides, s + 1))}
                  title={t.nextSlide}
                  className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)] disabled:opacity-40"
                >
                  <span className="hidden sm:inline">{t.nextSlide}</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              {/* Rendered Visual Slide Frame */}
              <div className="flex items-center justify-center overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-black/20 p-2 sm:p-4">
                <img
                  key={`${doc.id}-${currentSlide}`}
                  src={api.getDocumentPageImageUrl(doc.id, currentSlide)}
                  alt={t.slideLabel(currentSlide, totalSlides)}
                  className="max-h-[52vh] w-auto rounded-lg object-contain shadow-md"
                />
              </div>

              {/* Slide Number Strip */}
              {totalSlides > 1 && (
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  {Array.from({ length: totalSlides }, (_, idx) => idx + 1).map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setCurrentSlide(num)}
                      className={`h-7 min-w-7 shrink-0 rounded-lg px-2 text-xs font-medium transition ${
                        num === currentSlide
                          ? "bg-[var(--accent-bg)] text-[var(--accent-fg)]"
                          : "border border-[var(--border-subtle)] bg-[var(--bg-main)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      {num}
                    </button>
                  ))}
                </div>
              )}

              {/* Extracted Text for this slide */}
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)]/65 p-4">
                <div className="mb-2 flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
                  <span className="text-xs font-semibold text-[var(--text-secondary)]">
                    {t.extractedTextLabel} · {t.pageLabel(currentSlide)}
                  </span>
                  {currentSlideText && (
                    <button
                      type="button"
                      onClick={() => void handleCopy(`slide-${currentSlide}`, currentSlideText)}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                    >
                      {copiedKey === `slide-${currentSlide}` ? (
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
                  )}
                </div>
                {currentSlideText ? (
                  <pre className="whitespace-pre-wrap break-words font-sans text-sm leading-relaxed text-[var(--text-primary)]">
                    {currentSlideText}
                  </pre>
                ) : (
                  <p className="text-xs text-[var(--text-muted)]">{t.noTextAvailable}</p>
                )}
              </div>
            </div>
          ) : content.pages.length === 0 ? (
            <div className="flex h-full items-center justify-center text-center text-sm text-[var(--text-secondary)]">
              {t.noTextAvailable}
            </div>
          ) : visiblePages.length === 0 ? (
            <div className="flex h-full items-center justify-center text-center text-sm text-[var(--text-secondary)]">
              {t.noMatchingPages}
            </div>
          ) : (
            <div className="space-y-4">
              {visiblePages.map((p) => (
                <div
                  key={p.page}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)]/65 p-4"
                >
                  <div className="mb-2 flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
                    <span className="text-xs font-semibold text-[var(--text-secondary)]">
                      {t.pageLabel(p.page)}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopy(`p-${p.page}`, p.text)}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                    >
                      {copiedKey === `p-${p.page}` ? (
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
                  <pre className="whitespace-pre-wrap break-words font-sans text-sm leading-relaxed text-[var(--text-primary)]">
                    {highlightMatches(p.text, search)}
                  </pre>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
