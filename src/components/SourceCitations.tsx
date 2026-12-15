"use client";

import React, { useState } from "react";
import { ChevronDown, ChevronRight, FileText } from "lucide-react";
import { useAppSettings } from "@/context/AppSettingsContext";
import type { SourceItem } from "@/lib/types";

interface SourceCitationsProps {
  sources: SourceItem[];
}

export function SourceCitations({ sources }: SourceCitationsProps) {
  const { t } = useAppSettings();
  const [open, setOpen] = useState(false);

  if (!sources || sources.length === 0) return null;

  return (
    <div className="mt-3">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
      >
        <FileText className="h-3.5 w-3.5" />
        <span>{t.sourcesLabel(sources.length)}</span>
        {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
      </button>

      {open && (
        <div className="mt-2 space-y-2">
          {sources.map((src, idx) => (
            <div
              key={`${src.source}-${src.page}-${src.chunk_id}-${idx}`}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-xs"
            >
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-medium text-[var(--text-primary)]">
                  <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-md bg-[var(--bg-hover)] px-1.5 text-[11px] font-semibold">
                    {idx + 1}
                  </span>
                  <span className="truncate max-w-[260px]" title={src.source}>
                    {src.source}
                  </span>
                  <span className="text-[var(--text-muted)]">· {t.pageLabel(src.page)}</span>
                </div>
                <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                  {t.scoreLabel(src.score)}
                </span>
              </div>
              <p className="whitespace-pre-wrap leading-relaxed text-[var(--text-secondary)]">
                {src.text}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
