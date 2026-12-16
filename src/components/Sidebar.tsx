"use client";

import React, { useState } from "react";
import {
  Check,
  Code2,
  FolderOpen,
  Loader2,
  MessageSquare,
  Pencil,
  Plus,
  Settings,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useAppSettings } from "@/context/AppSettingsContext";
import type { Conversation, HealthResponse } from "@/lib/types";

export type ActiveSection = "chat" | "documents" | "code_reviewer";

interface SidebarProps {
  open: boolean;
  onCloseMobile: () => void;
  activeSection: ActiveSection;
  onChangeSection: (section: ActiveSection) => void;
  documentCount: number;
  conversations: Conversation[];
  activeConversationId: number | null;
  runningConversationIds: number[];
  onNewChat: () => void;
  onSelectConversation: (id: number) => void;
  onRenameConversation: (id: number, title: string) => Promise<void>;
  onDeleteConversation: (id: number) => Promise<void>;
  health: HealthResponse | null;
  backendError: boolean;
  onOpenSettings: () => void;
}

export function Sidebar({
  open,
  onCloseMobile,
  activeSection,
  onChangeSection,
  documentCount,
  conversations,
  activeConversationId,
  runningConversationIds,
  onNewChat,
  onSelectConversation,
  onRenameConversation,
  onDeleteConversation,
  health,
  backendError,
  onOpenSettings,
}: SidebarProps) {
  const { t } = useAppSettings();
  const [editingId, setEditingId] = useState<number | null>(null);
  const [draftTitle, setDraftTitle] = useState("");

  const startRename = (conv: Conversation) => {
    setEditingId(conv.id);
    setDraftTitle(conv.title);
  };

  const commitRename = async () => {
    if (editingId === null) return;
    const trimmed = draftTitle.trim();
    if (trimmed) {
      await onRenameConversation(editingId, trimmed);
    }
    setEditingId(null);
  };

  return (
    <>
      {/* Mobile backdrop */}
      {open && (
        <div
          onClick={onCloseMobile}
          className="fixed inset-0 z-30 bg-black/50 backdrop-blur-[1px] md:hidden"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-72 shrink-0 flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-sidebar)] transition-all duration-200 md:static ${
          open ? "translate-x-0 md:w-72" : "-translate-x-full md:w-0 md:overflow-hidden md:border-r-0"
        }`}
      >
        {/* Top brand */}
        <div className="flex items-center justify-between px-3.5 pt-3.5 pb-2">
          <div className="flex items-center gap-2 font-semibold tracking-tight text-[var(--text-primary)]">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--accent-bg)] text-[var(--accent-fg)]">
              <Sparkles className="h-4 w-4" />
            </span>
            <span className="text-[15px]">{t.brand}</span>
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] md:hidden"
            aria-label="Close sidebar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* New chat + Code Reviewer button + Section navigation (Chat / Documents) */}
        <div className="space-y-2 px-3 py-2">
          <button
            type="button"
            onClick={onNewChat}
            className="flex w-full items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5 text-sm font-medium text-[var(--text-primary)] transition hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]"
          >
            <Plus className="h-4 w-4" />
            <span>{t.newChat}</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeSection("code_reviewer")}
            aria-current={activeSection === "code_reviewer" ? "page" : undefined}
            className={`flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold shadow-sm transition active:scale-[0.99] ${
              activeSection === "code_reviewer"
                ? "bg-violet-600 text-white ring-2 ring-violet-400/50"
                : "bg-violet-600/90 text-white hover:bg-violet-500"
            }`}
          >
            <Code2 className="h-4 w-4" />
            <span>{t.openCodeReviewerStudio}</span>
          </button>

          <nav className="grid grid-cols-2 gap-1 rounded-xl bg-[var(--bg-main)] p-1 text-xs font-medium">
            <button
              type="button"
              onClick={() => onChangeSection("chat")}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 transition ${
                activeSection === "chat"
                  ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span>{t.navChat}</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeSection("documents")}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 transition ${
                activeSection === "documents"
                  ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <FolderOpen className="h-3.5 w-3.5" />
              <span>{t.navDocuments}</span>
              {documentCount > 0 && (
                <span className="rounded-full bg-[var(--bg-hover)] px-1.5 text-[10px] font-semibold">
                  {documentCount}
                </span>
              )}
            </button>
          </nav>
        </div>

        {/* Recent chats (full height, uncluttered) */}
        <div className="flex-1 overflow-y-auto px-3 py-2">
          <div className="mb-1.5 px-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            {t.recentChats}
          </div>
          {conversations.length === 0 ? (
            <p className="px-2 py-2 text-xs text-[var(--text-muted)]">{t.noChatsYet}</p>
          ) : (
            <div className="space-y-0.5">
              {conversations.map((conv) => {
                const isActive = activeSection === "chat" && conv.id === activeConversationId;
                const isEditing = editingId === conv.id;
                const isRunning = runningConversationIds.includes(conv.id);

                return (
                  <div
                    key={conv.id}
                    className={`group flex items-center gap-1.5 rounded-xl px-2.5 py-2 text-sm transition ${
                      isActive
                        ? "bg-[var(--bg-hover)] font-medium text-[var(--text-primary)]"
                        : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]/70 hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {isRunning ? (
                      <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-emerald-500" />
                    ) : conv.mode === "code_review" ? (
                      <Code2 className="h-3.5 w-3.5 shrink-0 text-violet-500/80" />
                    ) : (
                      <MessageSquare className="h-3.5 w-3.5 shrink-0 opacity-60" />
                    )}

                    {isEditing ? (
                      <div className="flex flex-1 items-center gap-1">
                        <input
                          value={draftTitle}
                          onChange={(e) => setDraftTitle(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") void commitRename();
                            if (e.key === "Escape") setEditingId(null);
                          }}
                          autoFocus
                          className="w-full rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-xs text-[var(--text-primary)] outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => void commitRename()}
                          className="p-0.5 text-emerald-500 hover:opacity-80"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => onSelectConversation(conv.id)}
                          className="min-w-0 flex-1 truncate text-left"
                          title={conv.title}
                        >
                          {conv.title}
                        </button>
                        <div className="hidden shrink-0 items-center gap-0.5 group-hover:flex">
                          <button
                            type="button"
                            onClick={() => startRename(conv)}
                            title={t.rename}
                            className="rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void onDeleteConversation(conv.id)}
                            title={t.delete}
                            className="rounded-md p-1 text-[var(--text-muted)] hover:bg-rose-500/15 hover:text-rose-500"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer status + Settings */}
        <div className="space-y-2 border-t border-[var(--border-subtle)] px-3 py-3 text-xs text-[var(--text-secondary)]">
          <button
            type="button"
            onClick={onOpenSettings}
            className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 font-medium text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <Settings className="h-4 w-4" />
            <span>{t.settings}</span>
          </button>

          <div className="flex items-center justify-between gap-2 px-2.5">
            <div className="flex items-center gap-2">
              <span
                className={`h-2 w-2 rounded-full ${
                  backendError
                    ? "bg-rose-500"
                    : health?.ollama_reachable
                      ? "bg-emerald-500"
                      : "bg-amber-500"
                }`}
              />
              <span className="truncate font-medium">
                {backendError
                  ? t.backendOffline
                  : health?.ollama_reachable
                    ? t.ollamaOnline
                    : t.ollamaOffline}
              </span>
            </div>
            {health && !backendError && (
              <span className="shrink-0 text-[11px] text-[var(--text-muted)]">
                {health.chunk_count} {t.chunks}
              </span>
            )}
          </div>
        </div>
      </aside>
    </>
  );
}
