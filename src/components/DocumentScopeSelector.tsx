"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Check, FileText, Folder, FolderOpen, X } from "lucide-react";
import { useAppSettings } from "@/context/AppSettingsContext";
import type { DocumentItem } from "@/lib/types";

interface DocumentScopeSelectorProps {
  documents: DocumentItem[];
  selectedDocIds: number[];
  onChangeSelectedDocIds: (ids: number[]) => void;
  onOpenDocumentsSection: () => void;
}

export function DocumentScopeSelector({
  documents,
  selectedDocIds,
  onChangeSelectedDocIds,
  onOpenDocumentsSection,
}: DocumentScopeSelectorProps) {
  const { t } = useAppSettings();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, []);

  const { folderGroups, standaloneDocs } = useMemo(() => {
    const groups = new Map<string, DocumentItem[]>();
    const loose: DocumentItem[] = [];
    for (const doc of documents) {
      const folder = (doc.folder_name || "").trim();
      if (folder) {
        const list = groups.get(folder) ?? [];
        list.push(doc);
        groups.set(folder, list);
      } else {
        loose.push(doc);
      }
    }
    return {
      folderGroups: Array.from(groups.entries()),
      standaloneDocs: loose,
    };
  }, [documents]);

  if (documents.length === 0) return null;

  const selectedSet = new Set(selectedDocIds);
  const isScoped = selectedDocIds.length > 0;

  const toggleDoc = (id: number) => {
    const next = new Set(selectedDocIds);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    onChangeSelectedDocIds(Array.from(next));
  };

  const toggleFolder = (docs: DocumentItem[]) => {
    const ids = docs.map((d) => d.id);
    const allSelected = ids.every((id) => selectedSet.has(id));
    const next = new Set(selectedDocIds);
    if (allSelected) {
      for (const id of ids) next.delete(id);
    } else {
      for (const id of ids) next.add(id);
    }
    onChangeSelectedDocIds(Array.from(next));
  };

  return (
    <div className="relative" ref={ref}>
      <div className="inline-flex items-center">
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          title={t.scopeSelectorTitle}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-medium transition ${
            isScoped
              ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
              : "border-[var(--border-subtle)] bg-[var(--bg-main)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
          }`}
        >
          <FolderOpen className="h-3.5 w-3.5" />
          <span>{isScoped ? t.selectedDocsScope(selectedDocIds.length) : t.allDocsScope}</span>
        </button>

        {isScoped && (
          <button
            type="button"
            onClick={() => onChangeSelectedDocIds([])}
            title={t.scopeUseAll}
            className="ml-1 rounded-lg p-1 text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-3 w-3" />
          </button>
        )}
      </div>

      {open && (
        <div className="absolute bottom-full left-0 z-50 mb-2 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2 shadow-xl">
          <div className="mb-1.5 flex items-center justify-between px-2 py-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              {t.scopeSelectorTitle}
            </span>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenDocumentsSection();
              }}
              className="text-[11px] font-medium text-emerald-600 hover:underline dark:text-emerald-400"
            >
              {t.manageDocs}
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              onChangeSelectedDocIds([]);
              setOpen(false);
            }}
            className={`mb-1 flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-xs font-medium transition ${
              !isScoped
                ? "bg-[var(--bg-hover)] text-[var(--text-primary)]"
                : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]/70 hover:text-[var(--text-primary)]"
            }`}
          >
            <span>{t.scopeUseAll}</span>
            {!isScoped && <Check className="h-3.5 w-3.5 text-emerald-500" />}
          </button>

          <div className="max-h-60 space-y-1 overflow-y-auto border-t border-[var(--border-subtle)] pt-1.5">
            {folderGroups.map(([folderName, docs]) => {
              const allInFolder = docs.every((d) => selectedSet.has(d.id));
              return (
                <div key={folderName} className="space-y-0.5">
                  <button
                    type="button"
                    onClick={() => toggleFolder(docs)}
                    className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-semibold text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      <Folder className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                      <span className="truncate">{folderName}</span>
                    </span>
                    <span
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                        allInFolder
                          ? "border-emerald-500 bg-emerald-500 text-white"
                          : "border-[var(--border-strong)]"
                      }`}
                    >
                      {allInFolder && <Check className="h-3 w-3" />}
                    </span>
                  </button>
                  <div className="space-y-0.5 pl-4">
                    {docs.map((doc) => {
                      const checked = selectedSet.has(doc.id);
                      return (
                        <button
                          key={doc.id}
                          type="button"
                          onClick={() => toggleDoc(doc.id)}
                          className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1 text-left text-xs text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                        >
                          <span className="flex min-w-0 items-center gap-1.5">
                            <FileText className="h-3 w-3 shrink-0 text-emerald-500" />
                            <span className="truncate">{doc.filename}</span>
                          </span>
                          <span
                            className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border ${
                              checked
                                ? "border-emerald-500 bg-emerald-500 text-white"
                                : "border-[var(--border-strong)]"
                            }`}
                          >
                            {checked && <Check className="h-2.5 w-2.5" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            {standaloneDocs.map((doc) => {
              const checked = selectedSet.has(doc.id);
              return (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => toggleDoc(doc.id)}
                  className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    <FileText className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                    <span className="truncate">{doc.filename}</span>
                  </span>
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                      checked
                        ? "border-emerald-500 bg-emerald-500 text-white"
                        : "border-[var(--border-strong)]"
                    }`}
                  >
                    {checked && <Check className="h-3 w-3" />}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
