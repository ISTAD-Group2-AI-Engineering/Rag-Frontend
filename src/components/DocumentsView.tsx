"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Eye,
  FileText,
  Folder,
  FolderUp,
  Loader2,
  MessageSquarePlus,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { DocumentPreviewModal } from "@/components/DocumentPreviewModal";
import { useAppSettings } from "@/context/AppSettingsContext";
import { extractDropEntries, folderFromRelativePath, formatFileSize } from "@/lib/fileDrop";
import type { DocumentItem, UploadFileEntry } from "@/lib/types";

interface DocumentsViewProps {
  documents: DocumentItem[];
  uploadingPdf: boolean;
  onUploadPdfs: (entries: UploadFileEntry[], fromFolder?: boolean) => Promise<void>;
  onDeleteDocument: (doc: DocumentItem) => Promise<void>;
  onDeleteFolder: (folderName: string, docs: DocumentItem[]) => Promise<void>;
  onAskWithDocs: (docIds: number[]) => void;
}

export function DocumentsView({
  documents,
  uploadingPdf,
  onUploadPdfs,
  onDeleteDocument,
  onDeleteFolder,
  onAskWithDocs,
}: DocumentsViewProps) {
  const { t } = useAppSettings();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  const [query, setQuery] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [collapsedFolders, setCollapsedFolders] = useState<Record<string, boolean>>({});
  const [previewDoc, setPreviewDoc] = useState<DocumentItem | null>(null);
  const [previewSiblings, setPreviewSiblings] = useState<DocumentItem[]>([]);

  useEffect(() => {
    const input = folderInputRef.current;
    if (!input) return;
    input.setAttribute("webkitdirectory", "");
    input.setAttribute("directory", "");
  }, []);

  const filteredDocs = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return documents;
    return documents.filter(
      (d) =>
        d.filename.toLowerCase().includes(q) ||
        (d.folder_name || "").toLowerCase().includes(q),
    );
  }, [documents, query]);

  const { folderGroups, standaloneDocs, totalPages, totalChunks } = useMemo(() => {
    const groups = new Map<string, DocumentItem[]>();
    const loose: DocumentItem[] = [];
    let pages = 0;
    let chunks = 0;

    for (const doc of documents) {
      pages += doc.page_count;
      chunks += doc.chunk_count;
    }

    for (const doc of filteredDocs) {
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
      totalPages: pages,
      totalChunks: chunks,
    };
  }, [documents, filteredDocs]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    await onUploadPdfs(
      Array.from(files).map((file) => ({ file, folderName: "" })),
      false,
    );
    e.target.value = "";
  };

  const handleFolderChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    await onUploadPdfs(
      Array.from(files).map((file) => ({
        file,
        folderName: folderFromRelativePath(file),
      })),
      true,
    );
    e.target.value = "";
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (uploadingPdf) return;
    const { entries, includedFolder } = await extractDropEntries(e.dataTransfer);
    if (entries.length > 0) {
      await onUploadPdfs(entries, includedFolder);
    }
  };

  const toggleFolder = (name: string) => {
    setCollapsedFolders((prev) => ({ ...prev, [name]: !prev[name] }));
  };

  return (
    <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
      <div className="mx-auto max-w-4xl space-y-6">
        {/* Header & Stats */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-2xl">
              {t.documents}
            </h1>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">{t.docsSectionSubtitle}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1 font-medium text-[var(--text-primary)]">
              {documents.length} PDF
            </span>
            <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1 text-[var(--text-secondary)]">
              {totalPages} {t.pages}
            </span>
            <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1 text-[var(--text-secondary)]">
              {totalChunks} {t.chunks}
            </span>
          </div>
        </div>

        {/* Upload Dropzone */}
        <input
          ref={fileInputRef}
          type="file"
          accept="application/pdf,.pdf"
          multiple
          className="hidden"
          onChange={handleFileChange}
        />
        <input
          ref={folderInputRef}
          type="file"
          multiple
          className="hidden"
          onChange={handleFolderChange}
        />

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => void handleDrop(e)}
          className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-6 text-center transition ${
            isDragging
              ? "border-emerald-500 bg-emerald-500/10"
              : "border-[var(--border-strong)] bg-[var(--bg-surface)]"
          }`}
        >
          {uploadingPdf ? (
            <div className="flex items-center gap-2.5 py-3 text-sm font-medium text-[var(--text-primary)]">
              <Loader2 className="h-5 w-5 animate-spin text-emerald-500" />
              <span>{t.uploading}</span>
            </div>
          ) : (
            <>
              <p className="text-sm font-medium text-[var(--text-primary)]">{t.uploadPdfHint}</p>
              <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-bg)] px-4 py-2 text-xs font-semibold text-[var(--accent-fg)] transition hover:opacity-85"
                >
                  <Upload className="h-4 w-4" />
                  <span>{t.uploadPdf}</span>
                </button>
                <button
                  type="button"
                  onClick={() => folderInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-main)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
                >
                  <FolderUp className="h-4 w-4" />
                  <span>{t.uploadFolder}</span>
                </button>
              </div>
            </>
          )}
        </div>

        {/* Search bar */}
        {documents.length > 0 && (
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.searchDocsPlaceholder}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-2.5 pr-4 pl-10 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--border-strong)]"
            />
          </div>
        )}

        {/* Empty states */}
        {documents.length === 0 ? (
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-10 text-center text-sm text-[var(--text-secondary)]">
            {t.noDocuments}
          </div>
        ) : filteredDocs.length === 0 ? (
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center text-sm text-[var(--text-secondary)]">
            {t.noMatchingDocs}
          </div>
        ) : (
          <div className="space-y-6">
            {/* Folders */}
            {folderGroups.length > 0 && (
              <section className="space-y-3">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  {t.foldersLabel} ({folderGroups.length})
                </h2>

                <div className="space-y-3">
                  {folderGroups.map(([folderName, docs]) => {
                    const isCollapsed = Boolean(collapsedFolders[folderName]);
                    const folderPages = docs.reduce((acc, d) => acc + d.page_count, 0);
                    const folderChunks = docs.reduce((acc, d) => acc + d.chunk_count, 0);

                    return (
                      <div
                        key={folderName}
                        className="overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                          <button
                            type="button"
                            onClick={() => toggleFolder(folderName)}
                            className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                          >
                            {isCollapsed ? (
                              <ChevronRight className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                            ) : (
                              <ChevronDown className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                            )}
                            <Folder className="h-4 w-4 shrink-0 text-amber-500" />
                            <div className="min-w-0">
                              <div className="truncate text-sm font-semibold text-[var(--text-primary)]">
                                {folderName}
                              </div>
                              <div className="text-xs text-[var(--text-muted)]">
                                {docs.length} PDF · {folderPages} {t.pages} · {folderChunks}{" "}
                                {t.chunks}
                              </div>
                            </div>
                          </button>

                          <div className="flex shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setPreviewDoc(docs[0]);
                                setPreviewSiblings(docs);
                              }}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              <span>{t.viewText}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onAskWithDocs(docs.map((d) => d.id))}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]"
                            >
                              <MessageSquarePlus className="h-3.5 w-3.5" />
                              <span>{t.askInChat}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void onDeleteFolder(folderName, docs)}
                              title={t.deleteFolder}
                              className="rounded-xl p-2 text-[var(--text-muted)] transition hover:bg-rose-500/15 hover:text-rose-500"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>

                        {!isCollapsed && (
                          <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)] bg-[var(--bg-main)]/40">
                            {docs.map((doc) => (
                              <div
                                key={doc.id}
                                className="flex items-center justify-between gap-3 px-4 py-2.5 pl-10"
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPreviewDoc(doc);
                                    setPreviewSiblings(docs);
                                  }}
                                  className="flex min-w-0 flex-1 items-center gap-2.5 text-left hover:opacity-85"
                                >
                                  <FileText className="h-4 w-4 shrink-0 text-emerald-500" />
                                  <div className="min-w-0">
                                    <div
                                      className="truncate text-sm font-medium text-[var(--text-primary)]"
                                      title={doc.filename}
                                    >
                                      {doc.filename}
                                    </div>
                                    <div className="text-xs text-[var(--text-muted)]">
                                      {formatFileSize(doc.size_bytes)} · {doc.page_count} {t.pages}{" "}
                                      · {doc.chunk_count} {t.chunks}
                                    </div>
                                  </div>
                                </button>

                                <div className="flex shrink-0 items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPreviewDoc(doc);
                                      setPreviewSiblings(docs);
                                    }}
                                    title={t.viewText}
                                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                                  >
                                    <Eye className="h-3.5 w-3.5" />
                                    <span className="hidden sm:inline">{t.viewText}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onAskWithDocs([doc.id])}
                                    title={t.askInChat}
                                    className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                                  >
                                    {t.askInChat}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void onDeleteDocument(doc)}
                                    title={t.delete}
                                    className="rounded-lg p-1.5 text-[var(--text-muted)] transition hover:bg-rose-500/15 hover:text-rose-500"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Standalone Files */}
            {standaloneDocs.length > 0 && (
              <section className="space-y-3">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  {t.filesLabel} ({standaloneDocs.length})
                </h2>

                <div className="divide-y divide-[var(--border-subtle)] overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                  {standaloneDocs.map((doc) => (
                    <div
                      key={doc.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setPreviewDoc(doc);
                          setPreviewSiblings([]);
                        }}
                        className="flex min-w-0 flex-1 items-center gap-3 text-left hover:opacity-85"
                      >
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-500">
                          <FileText className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <div
                            className="truncate text-sm font-medium text-[var(--text-primary)]"
                            title={doc.filename}
                          >
                            {doc.filename}
                          </div>
                          <div className="text-xs text-[var(--text-muted)]">
                            {formatFileSize(doc.size_bytes)} · {doc.page_count} {t.pages} ·{" "}
                            {doc.chunk_count} {t.chunks}
                          </div>
                        </div>
                      </button>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setPreviewDoc(doc);
                            setPreviewSiblings([]);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>{t.viewText}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onAskWithDocs([doc.id])}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]"
                        >
                          <MessageSquarePlus className="h-3.5 w-3.5" />
                          <span>{t.askInChat}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteDocument(doc)}
                          title={t.delete}
                          className="rounded-xl p-2 text-[var(--text-muted)] transition hover:bg-rose-500/15 hover:text-rose-500"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </div>

      <DocumentPreviewModal
        doc={previewDoc}
        siblingDocs={previewSiblings}
        onSelectDoc={(next) => setPreviewDoc(next)}
        onClose={() => {
          setPreviewDoc(null);
          setPreviewSiblings([]);
        }}
        onAskWithDocs={onAskWithDocs}
      />
    </div>
  );
}
