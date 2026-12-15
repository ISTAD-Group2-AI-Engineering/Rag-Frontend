"use client";

import React, { useEffect, useRef } from "react";
import { ArrowUp, Loader2, Paperclip, Square } from "lucide-react";
import { DocumentScopeSelector } from "@/components/DocumentScopeSelector";
import { ModelSelector } from "@/components/ModelSelector";
import { useAppSettings } from "@/context/AppSettingsContext";
import type { ChatMode, DocumentItem, ModelItem, UploadFileEntry } from "@/lib/types";

interface ChatInputProps {
  value: string;
  onChange: (val: string) => void;
  onSend: () => void;
  onStop: () => void;
  isStreaming: boolean;
  uploadingPdf: boolean;
  onUploadPdfs: (entries: UploadFileEntry[], fromFolder?: boolean) => Promise<void>;
  mode: ChatMode;
  onModeChange: (mode: ChatMode) => void;
  models: ModelItem[];
  selectedModel: string;
  onSelectModel: (modelId: string) => void;
  onPullModel: (modelId: string) => Promise<void>;
  pullingModel: string | null;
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
  mode,
  onModeChange,
  models,
  selectedModel,
  onSelectModel,
  onPullModel,
  pullingModel,
  ollamaReachable,
  documents,
  selectedDocIds,
  onChangeSelectedDocIds,
  onOpenDocumentsSection,
}: ChatInputProps) {
  const { t } = useAppSettings();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [value]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (!isStreaming && value.trim()) {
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

  const modes: { id: ChatMode; label: string; title: string }[] = [
    { id: "auto", label: t.modeAuto, title: t.modeAutoDesc },
    { id: "rag", label: t.modeRag, title: t.modeRagDesc },
    { id: "general", label: t.modeGeneral, title: t.modeGeneralDesc },
  ];

  return (
    <div className="shrink-0 bg-[var(--bg-main)] px-4 pt-2 pb-4">
      <div className="mx-auto max-w-3xl">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-sm transition focus-within:border-[var(--border-strong)]">
          <textarea
            ref={textareaRef}
            rows={1}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={t.composerPlaceholder}
            disabled={isStreaming}
            className="w-full resize-none bg-transparent px-4 pt-3.5 pb-2 text-[15px] leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none disabled:opacity-70"
          />

          <div className="flex flex-wrap items-center justify-between gap-2 px-3 pb-2.5 pt-1">
            {/* Left controls: Attach PDF + RAG mode segmented pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf,.pdf"
                multiple
                className="hidden"
                onChange={handleFileChange}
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

              <div className="flex items-center rounded-xl bg-[var(--bg-main)] p-0.5 text-xs">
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
                onPullModel={onPullModel}
                pullingModel={pullingModel}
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
                  disabled={!value.trim()}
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
