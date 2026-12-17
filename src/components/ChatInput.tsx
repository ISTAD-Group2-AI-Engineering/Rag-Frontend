"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  BookOpen,
  Check,
  ChevronDown,
  Code2,
  FileCode2,
  Loader2,
  MessageSquare,
  Paperclip,
  Plus,
  Sparkles,
  Square,
  X,
} from "lucide-react";
import { DocumentScopeSelector } from "@/components/DocumentScopeSelector";
import { ModelSelector } from "@/components/ModelSelector";
import { useAppSettings } from "@/context/AppSettingsContext";
import type {
  AttachedCodeFile,
  ChatMode,
  DocumentItem,
  ModelItem,
  UploadFileEntry,
} from "@/lib/types";

const CODE_FILE_ACCEPT =
  ".py,.js,.ts,.tsx,.jsx,.java,.go,.rs,.c,.cpp,.h,.hpp,.cs,.php,.rb,.kt,.swift,.sql,.sh,.bash,.yaml,.yml,.json,.html,.css,.scss,.md,.txt,.diff,.patch";

interface ChatInputProps {
  value: string;
  onChange: (val: string) => void;
  onSend: () => void;
  onStop: () => void;
  isStreaming: boolean;
  uploadingPdf: boolean;
  onUploadPdfs: (entries: UploadFileEntry[], fromFolder?: boolean) => Promise<void>;
  attachedCodeFiles: AttachedCodeFile[];
  onAddCodeFiles: (files: File[]) => Promise<void>;
  onRemoveCodeFile: (id: string) => void;
  onLoadSampleCode?: () => void;
  mode: ChatMode;
  onModeChange: (mode: ChatMode) => void;
  models: ModelItem[];
  selectedModel: string;
  onSelectModel: (modelId: string) => void;
  ollamaReachable: boolean;
  documents: DocumentItem[];
  selectedDocIds: number[];
  onChangeSelectedDocIds: (ids: number[]) => void;
  onOpenDocumentsSection: () => void;
}

export function ChatInput({
  value,
  onChange,
  onSend,
  onStop,
  isStreaming,
  uploadingPdf,
  onUploadPdfs,
  attachedCodeFiles,
  onAddCodeFiles,
  onRemoveCodeFile,
  onLoadSampleCode,
  mode,
  onModeChange,
  models,
  selectedModel,
  onSelectModel,
  ollamaReachable,
  documents,
  selectedDocIds,
  onChangeSelectedDocIds,
  onOpenDocumentsSection,
}: ChatInputProps) {
  const { t } = useAppSettings();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const codeFileInputRef = useRef<HTMLInputElement>(null);
  const attachMenuRef = useRef<HTMLDivElement>(null);
  const modeMenuRef = useRef<HTMLDivElement>(null);
  const [draggingOver, setDraggingOver] = useState(false);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [modeMenuOpen, setModeMenuOpen] = useState(false);

  const canSend = Boolean(value.trim() || attachedCodeFiles.length > 0);
  const isCodeReviewMode = mode === "code_review";

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (attachMenuRef.current && !attachMenuRef.current.contains(e.target as Node)) {
        setAttachMenuOpen(false);
      }
      if (modeMenuRef.current && !modeMenuRef.current.contains(e.target as Node)) {
        setModeMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setAttachMenuOpen(false);
        setModeMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, []);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 220)}px`;
  }, [value]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (canSend) {
        onSend();
      }
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    await onUploadPdfs(
      Array.from(files).map((file) => ({ file, folderName: "" })),
      false,
    );
    e.target.value = "";
  };

  const handleCodeFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    await onAddCodeFiles(Array.from(files));
    e.target.value = "";
  };

  const modeOptions: {
    id: ChatMode;
    label: string;
    desc: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: "auto", label: t.modeAuto, desc: t.modeAutoDesc, icon: Sparkles },
    { id: "rag", label: t.modeRag, desc: t.modeRagDesc, icon: BookOpen },
    { id: "general", label: t.modeGeneral, desc: t.modeGeneralDesc, icon: MessageSquare },
    { id: "code_review", label: t.modeCodeReview, desc: t.modeCodeReviewDesc, icon: Code2 },
  ];

  const activeModeMeta = modeOptions.find((m) => m.id === mode) ?? modeOptions[0];
  const ActiveModeIcon = activeModeMeta.icon;

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setDraggingOver(false);
    const files = Array.from(e.dataTransfer.files || []);
    if (files.length === 0) return;
    const pdfs = files.filter((f) => f.name.toLowerCase().endsWith(".pdf"));
    const codeFiles = files.filter((f) => !f.name.toLowerCase().endsWith(".pdf"));
    if (pdfs.length > 0) {
      await onUploadPdfs(
        pdfs.map((file) => ({ file, folderName: "" })),
        false,
      );
    }
    if (codeFiles.length > 0) {
      await onAddCodeFiles(codeFiles);
    }
  };

  return (
    <div className="shrink-0 bg-[var(--bg-main)] px-4 pt-2 pb-4">
      <div className="mx-auto max-w-3xl">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDraggingOver(true);
          }}
          onDragLeave={() => setDraggingOver(false)}
          onDrop={(e) => void handleDrop(e)}
          className={`rounded-2xl border bg-[var(--bg-surface)] shadow-sm transition focus-within:border-[var(--border-strong)] ${
            draggingOver
              ? "border-violet-500 ring-2 ring-violet-500/20"
              : isCodeReviewMode
                ? "border-violet-500/40 focus-within:border-violet-500/65"
                : "border-[var(--border-subtle)]"
          }`}
        >
          {/* Attached code file chips */}
          {attachedCodeFiles.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 border-b border-[var(--border-subtle)] px-3.5 py-2">
              {attachedCodeFiles.map((file) => (
                <span
                  key={file.id}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-violet-500/30 bg-violet-500/10 px-2.5 py-1 text-xs text-[var(--text-primary)]"
                >
                  <FileCode2 className="h-3.5 w-3.5 shrink-0 text-violet-500" />
                  <span className="max-w-44 truncate font-mono text-[11px] font-medium">
                    {file.filename}
                  </span>
                  <span className="text-[10px] text-[var(--text-muted)]">
                    · {t.linesCount(file.lineCount)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onRemoveCodeFile(file.id)}
                    aria-label={`Remove ${file.filename}`}
                    className="rounded p-0.5 text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          )}

          <textarea
            ref={textareaRef}
            rows={1}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              isCodeReviewMode ? t.composerPlaceholderCodeReview : t.composerPlaceholder
            }
            className={`w-full resize-none bg-transparent px-4 pt-3.5 pb-2 text-[15px] leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none ${
              isCodeReviewMode && value.includes("\n") ? "font-mono text-[13px]" : ""
            }`}
          />

          <div className="flex items-center justify-between gap-2 px-3 pb-2.5 pt-1">
            {/* Minimal Left controls: + Attach menu · Mode dropdown · Docs scope */}
            <div className="flex min-w-0 items-center gap-1.5">
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf,.pdf"
                multiple
                className="hidden"
                onChange={handleFileChange}
              />

              <input
                ref={codeFileInputRef}
                type="file"
                accept={CODE_FILE_ACCEPT}
                multiple
                className="hidden"
                onChange={handleCodeFileChange}
              />

              {/* Single + Attach popover */}
              <div className="relative" ref={attachMenuRef}>
                <button
                  type="button"
                  disabled={uploadingPdf || isStreaming}
                  onClick={() => {
                    setModeMenuOpen(false);
                    setAttachMenuOpen((prev) => !prev);
                  }}
                  title={`${t.attachPdf} / ${t.attachCodeFile}`}
                  aria-label={`${t.attachPdf} / ${t.attachCodeFile}`}
                  aria-expanded={attachMenuOpen}
                  className={`flex h-8 w-8 items-center justify-center rounded-xl border transition disabled:opacity-50 ${
                    attachMenuOpen
                      ? "border-[var(--border-strong)] bg-[var(--bg-hover)] text-[var(--text-primary)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-main)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {uploadingPdf ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Plus className="h-4 w-4" />
                  )}
                </button>

                {attachMenuOpen && (
                  <div className="absolute bottom-full left-0 z-50 mb-2 w-52 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 shadow-xl">
                    <button
                      type="button"
                      disabled={uploadingPdf}
                      onClick={() => {
                        setAttachMenuOpen(false);
                        fileInputRef.current?.click();
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
                    >
                      <Paperclip className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                      <span>{t.attachPdf}</span>
                    </button>

                    <button
                      type="button"
                      disabled={isStreaming}
                      onClick={() => {
                        setAttachMenuOpen(false);
                        codeFileInputRef.current?.click();
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
                    >
                      <FileCode2 className="h-3.5 w-3.5 text-violet-500" />
                      <span>{t.attachCodeFile}</span>
                    </button>

                    {onLoadSampleCode && (
                      <button
                        type="button"
                        onClick={() => {
                          setAttachMenuOpen(false);
                          onLoadSampleCode();
                        }}
                        className="mt-0.5 flex w-full items-center gap-2.5 rounded-xl border-t border-[var(--border-subtle)] px-2.5 py-2 text-left text-xs font-medium text-violet-600 transition hover:bg-violet-500/10 dark:text-violet-400"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>{t.trySampleCode}</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Single compact Mode dropdown */}
              <div className="relative" ref={modeMenuRef}>
                <button
                  type="button"
                  onClick={() => {
                    setAttachMenuOpen(false);
                    setModeMenuOpen((prev) => !prev);
                  }}
                  title={activeModeMeta.desc}
                  aria-expanded={modeMenuOpen}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium transition ${
                    isCodeReviewMode
                      ? "border-violet-500/40 bg-violet-500/12 text-violet-600 hover:bg-violet-500/20 dark:text-violet-400"
                      : "border-[var(--border-subtle)] bg-[var(--bg-main)] text-[var(--text-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]"
                  }`}
                >
                  <ActiveModeIcon className="h-3.5 w-3.5 shrink-0" />
                  <span>{activeModeMeta.label}</span>
                  <ChevronDown className="h-3 w-3 opacity-60" />
                </button>

                {modeMenuOpen && (
                  <div className="absolute bottom-full left-0 z-50 mb-2 w-64 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 shadow-xl">
                    {modeOptions.map((opt) => {
                      const Icon = opt.icon;
                      const active = mode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            onModeChange(opt.id);
                            setModeMenuOpen(false);
                          }}
                          className={`flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-left transition ${
                            active
                              ? "bg-[var(--bg-hover)] text-[var(--text-primary)]"
                              : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                          }`}
                        >
                          <Icon
                            className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                              opt.id === "code_review"
                                ? "text-violet-500"
                                : active
                                  ? "text-[var(--text-primary)]"
                                  : "text-[var(--text-muted)]"
                            }`}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold text-[var(--text-primary)]">
                              {opt.label}
                            </div>
                            <div className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-[var(--text-muted)]">
                              {opt.desc}
                            </div>
                          </div>
                          {active && <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {mode !== "general" && (
                <DocumentScopeSelector
                  documents={documents}
                  selectedDocIds={selectedDocIds}
                  onChangeSelectedDocIds={onChangeSelectedDocIds}
                  onOpenDocumentsSection={onOpenDocumentsSection}
                />
              )}
            </div>

            {/* Right controls: Model selector right next to Send / Stop (Claude style) */}
            <div className="ml-auto flex items-center gap-1.5">
              <ModelSelector
                models={models}
                selectedModel={selectedModel}
                onSelectModel={onSelectModel}
                ollamaReachable={ollamaReachable}
                direction="up"
                align="right"
                compact
              />

              {isStreaming && (
                <button
                  type="button"
                  onClick={onStop}
                  title={t.stop}
                  aria-label={t.stop}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-bg)] text-[var(--accent-fg)] transition hover:opacity-85"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                </button>
              )}

              {(!isStreaming || canSend) && (
                <button
                  type="button"
                  onClick={onSend}
                  disabled={!canSend}
                  title={t.send}
                  aria-label={t.send}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-bg)] text-[var(--accent-fg)] transition hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-30"
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </div>

        <p className="mt-2 text-center text-[11px] text-[var(--text-muted)]">{t.disclaimer}</p>
      </div>
    </div>
  );
}
