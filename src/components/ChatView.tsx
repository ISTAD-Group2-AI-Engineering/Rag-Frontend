"use client";

import React, { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  Check,
  Copy,
  FileSearch,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
} from "lucide-react";
import { useAppSettings } from "@/context/AppSettingsContext";
import { SourceCitations } from "@/components/SourceCitations";
import type { Message } from "@/lib/types";

interface ChatViewProps {
  messages: Message[];
  isStreaming: boolean;
  documentCount: number;
  onSelectSuggestion: (prompt: string) => void;
  onFeedback: (messageId: number, value: -1 | 0 | 1) => Promise<void>;
}

export function ChatView({
  messages,
  isStreaming,
  documentCount,
  onSelectSuggestion,
  onFeedback,
}: ChatViewProps) {
  const { t } = useAppSettings();
  const bottomRef = useRef<HTMLDivElement>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isStreaming]);

  const handleCopy = async (id: number, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1500);
    } catch {
      // clipboard blocked
    }
  };

  if (messages.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-4 py-10">
        <div className="w-full max-w-2xl text-center">
          <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-sm">
            <Sparkles className="h-6 w-6 text-[var(--text-primary)]" />
          </div>

          <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-3xl">
            {t.welcomeTitle}
          </h1>

          <p className="mx-auto mt-2.5 max-w-lg text-sm leading-relaxed text-[var(--text-secondary)]">
            {documentCount > 0
              ? t.welcomeSubtitleWithDocs(documentCount)
              : t.welcomeSubtitleNoDocs}
          </p>

          {/* 4 clean Claude/ChatGPT starter prompt cards */}
          <div className="mt-8 grid grid-cols-1 gap-2.5 text-left sm:grid-cols-2">
            {t.suggestions.map((item, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => onSelectSuggestion(item.prompt)}
                className="group rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 transition hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]/60"
              >
                <div className="text-sm font-medium text-[var(--text-primary)]">
                  {item.title}
                </div>
                <div className="mt-1 line-clamp-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {item.prompt}
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto px-4 py-6">
      <div className="mx-auto max-w-3xl space-y-6">
        {messages.map((msg, idx) => {
          const isUser = msg.role === "user";
          const isLastAssistant = !isUser && idx === messages.length - 1;

          if (isUser) {
            return (
              <div key={msg.id} className="flex justify-end">
                <div className="max-w-[85%] rounded-2xl rounded-br-md bg-[var(--bg-user-bubble)] px-4 py-3 text-[15px] leading-relaxed text-[var(--text-primary)] whitespace-pre-wrap sm:max-w-[78%]">
                  {msg.content}
                </div>
              </div>
            );
          }

          const badgeLabel =
            msg.answer_mode === "rag"
              ? t.badgeRag
              : msg.answer_mode === "not_found"
                ? t.badgeNotFound
                : msg.answer_mode === "general"
                  ? t.badgeGeneral
                  : null;

          return (
            <div key={msg.id} className="flex items-start gap-3.5">
              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]">
                <Sparkles className="h-4 w-4" />
              </div>

              <div className="min-w-0 flex-1">
                {/* Metadata row */}
                <div className="mb-1.5 flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-[var(--text-primary)]">
                    {t.brand}
                  </span>
                  {badgeLabel && (
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                        msg.answer_mode === "rag"
                          ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                          : msg.answer_mode === "not_found"
                            ? "bg-amber-500/12 text-amber-600 dark:text-amber-400"
                            : "bg-sky-500/12 text-sky-600 dark:text-sky-400"
                      }`}
                    >
                      {msg.answer_mode === "rag" && <FileSearch className="h-3 w-3" />}
                      {badgeLabel}
                    </span>
                  )}
                  {msg.model_used && (
                    <span className="text-[11px] text-[var(--text-muted)]">{msg.model_used}</span>
                  )}
                  {msg.latency_ms > 0 && (
                    <span className="text-[11px] text-[var(--text-muted)]">
                      · {(msg.latency_ms / 1000).toFixed(1)}s
                    </span>
                  )}
                </div>

                {/* Message content */}
                {msg.content ? (
                  <div className="chat-markdown text-[15px] text-[var(--text-primary)]">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 py-1 text-sm text-[var(--text-muted)]">
                    <span className="inline-flex gap-1">
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-current [animation-delay:-0.2s]" />
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-current [animation-delay:-0.1s]" />
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-current" />
                    </span>
                    <span>{t.thinking}</span>
                  </div>
                )}

                {/* Retrieved PDF citations */}
                <SourceCitations sources={msg.sources} />

                {/* Action bar (copy + feedback) */}
                {msg.id > 0 && (!isStreaming || !isLastAssistant) && (
                  <div className="mt-2.5 flex items-center gap-1 text-[var(--text-muted)]">
                    <button
                      type="button"
                      onClick={() => void handleCopy(msg.id, msg.content)}
                      title={copiedId === msg.id ? t.copied : t.copy}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                    >
                      {copiedId === msg.id ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-500" />
                          <span>{t.copied}</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          <span>{t.copy}</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => void onFeedback(msg.id, msg.feedback === 1 ? 0 : 1)}
                      title={t.helpful}
                      className={`rounded-lg p-1.5 transition hover:bg-[var(--bg-hover)] ${
                        msg.feedback === 1
                          ? "text-emerald-500"
                          : "hover:text-[var(--text-primary)]"
                      }`}
                    >
                      <ThumbsUp className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => void onFeedback(msg.id, msg.feedback === -1 ? 0 : -1)}
                      title={t.notHelpful}
                      className={`rounded-lg p-1.5 transition hover:bg-[var(--bg-hover)] ${
                        msg.feedback === -1
                          ? "text-rose-500"
                          : "hover:text-[var(--text-primary)]"
                      }`}
                    >
                      <ThumbsDown className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>
    </div>
  );
}
