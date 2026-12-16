"use client";

import React, { useEffect, useRef, useState } from "react";
import { ArrowUp, Code2, FileCode2, Loader2, Paperclip, Sparkles, Square, X } from "lucide-react";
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
  const lastChatModeRef = useRef<ChatMode>("auto");
  const [draggingOver, setDraggingOver] = useState(false);

  const canSend = Boolean(value.trim() || attachedCodeFiles.length > 0);
  const isCodeReviewMode = mode === "code_review";

  useEffect(() => {
    if (mode !== "code_review") {
      lastChatModeRef.current = mode;
    }
  }, [mode]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 220)}px`;
  }, [value]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (!isStreaming && canSend) {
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

  const modes: { id: ChatMode; label: string; title: string }[] = [
    { id: "auto", label: t.modeAuto, title: t.modeAutoDesc },
    { id: "rag", label: t.modeRag, title: t.modeRagDesc },
    { id: "general", label: t.modeGeneral, title: t.modeGeneralDesc },
  ];

  const handleToggleCodeReview = () => {
    if (isCodeReviewMode) {
      onModeChange(lastChatModeRef.current);
    } else {
      onModeChange("code_review");
    }
  };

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
            disabled={isStreaming}
            className={`w-full resize-none bg-transparent px-4 pt-3.5 pb-2 text-[15px] leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none disabled:opacity-70 ${
              isCodeReviewMode && value.includes("\n") ? "font-mono text-[13px]" : ""
            }`}
          />

          <div className="flex flex-wrap items-center justify-between gap-2 px-3 pb-2.5 pt-1">
            {/* Left controls: Attach PDF + Attach Code + Mode pills + Scope */}
            <div className="flex flex-wrap items-center gap-1.5">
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

              <button
                type="button"
                disabled={uploadingPdf}
                onClick={() => fileInputRef.current?.click()}
                title={t.attachPdf}
                className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-50"
              >
                {uploadingPdf ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Paperclip className="h-4 w-4" />
                )}
                <span className="hidden sm:inline">{t.attachPdf}</span>
              </button>

              <button
                type="button"
                disabled={isStreaming}
                onClick={() => codeFileInputRef.current?.click()}
                title={t.attachCodeFile}
                className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium transition disabled:opacity-50 ${
                  isCodeReviewMode
                    ? "bg-violet-500/12 text-violet-600 hover:bg-violet-500/20 dark:text-violet-400"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                }`}
              >
                <FileCode2 className="h-4 w-4" />
                <span className="hidden sm:inline">{t.attachCodeFile}</span>
              </button>

              <div className="flex flex-wrap items-center rounded-xl bg-[var(--bg-main)] p-0.5 text-xs">
                {modes.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    title={item.title}
                    onClick={() => onModeChange(item.id)}
                    className={`rounded-lg px-2.5 py-1 font-medium transition ${
                      mode === item.id
                        ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm"
                        : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                title={t.modeCodeReviewDesc}
                aria-pressed={isCodeReviewMode}
                onClick={handleToggleCodeReview}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                  isCodeReviewMode
                    ? "border-violet-600 bg-violet-600 text-white shadow-sm hover:bg-violet-500"
                    : "border-[var(--border-subtle)] bg-[var(--bg-main)] text-[var(--text-primary)] hover:border-violet-500/40 hover:bg-violet-500/10 hover:text-violet-600 dark:hover:text-violet-400"
                }`}
              >
                <Code2 className="h-3.5 w-3.5" />
                <span>{t.modeCodeReview}</span>
              </button>

              {isCodeReviewMode && !value.trim() && attachedCodeFiles.length === 0 && onLoadSampleCode && (
                <button
                  type="button"
                  onClick={onLoadSampleCode}
                  className="inline-flex items-center gap-1 rounded-xl border border-violet-500/30 bg-violet-500/8 px-2.5 py-1 text-xs font-medium text-violet-600 transition hover:bg-violet-500/15 dark:text-violet-400"
                >
                  <Sparkles className="h-3 w-3" />
                  <span>{t.trySampleCode}</span>
                </button>
              )}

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

              {isStreaming ? (
                <button
                  type="button"
                  onClick={onStop}
                  title={t.stop}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-bg)] text-[var(--accent-fg)] transition hover:opacity-85"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onSend}
                  disabled={!canSend}
                  title={t.send}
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
