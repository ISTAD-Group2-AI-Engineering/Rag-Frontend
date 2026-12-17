"use client";

import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Loader2,
  Moon,
  RefreshCw,
  RotateCcw,
  Settings,
  Sun,
  Trash2,
  X,
} from "lucide-react";
import { ModelSelector } from "@/components/ModelSelector";
import { useAppSettings } from "@/context/AppSettingsContext";
import type { ChatMode, HealthResponse, ModelItem, ModelPullJob } from "@/lib/types";

const QUICK_PULL_MODELS = ["gemma3:1b", "qwen2.5:1.5b", "qwen2.5:0.5b", "gemma3:4b", "qwen2.5:7b"];

function formatMB(bytes: number): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes >= 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }
  return `${Math.round(bytes / (1024 * 1024))} MB`;
}

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  models: ModelItem[];
  selectedModel: string;
  onSelectModel: (modelId: string) => void;
  pullJobs: ModelPullJob[];
  onStartPullModel: (modelId: string) => Promise<void>;
  onCancelPullModel: (modelId: string) => Promise<void>;
  onDeleteModel: (modelId: string) => Promise<void>;
  health: HealthResponse | null;
  backendError: boolean;
  onRefreshSystem: () => Promise<void>;
  onDefaultModeApplied: (mode: ChatMode) => void;
}

export function SettingsModal({
  open,
  onClose,
  models,
  selectedModel,
  onSelectModel,
  pullJobs,
  onStartPullModel,
  onCancelPullModel,
  onDeleteModel,
  health,
  backendError,
  onRefreshSystem,
  onDefaultModeApplied,
}: SettingsModalProps) {
  const {
    theme,
    setTheme,
    language,
    setLanguage,
    keepBackgroundChats,
    setKeepBackgroundChats,
    defaultMode,
    setDefaultMode,
    topK,
    setTopK,
    minScore,
    setMinScore,
    resetSettings,
    t,
  } = useAppSettings();

  const [customModel, setCustomModel] = useState("");
  const [submittingPull, setSubmittingPull] = useState(false);
  const [cancellingModel, setCancellingModel] = useState<string | null>(null);
  const [deletingModel, setDeletingModel] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const installedModels = health?.installed_models ?? [];
  const installedSet = new Set(installedModels);
  const suggestedToPull = QUICK_PULL_MODELS.filter(
    (m) => !installedSet.has(m) && !installedSet.has(`${m}:latest`),
  );

  const handlePullSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = customModel.trim();
    if (!target || submittingPull) return;
    setSubmittingPull(true);
    try {
      await onStartPullModel(target);
      setCustomModel("");
    } finally {
      setSubmittingPull(false);
    }
  };

  const handleCancelPull = async (modelId: string) => {
    setCancellingModel(modelId);
    try {
      await onCancelPullModel(modelId);
    } finally {
      setCancellingModel(null);
    }
  };

  const handleDelete = async (modelId: string) => {
    setDeletingModel(modelId);
    try {
      await onDeleteModel(modelId);
    } finally {
      setDeletingModel(null);
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefreshSystem();
    } finally {
      setRefreshing(false);
    }
  };

  const modeOptions: { id: ChatMode; label: string }[] = [
    { id: "auto", label: t.modeAuto },
    { id: "rag", label: t.modeRag },
    { id: "general", label: t.modeGeneral },
    { id: "code_review", label: t.modeCodeReview },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={t.settings}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--bg-hover)] text-[var(--text-primary)]">
              <Settings className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">{t.settings}</h2>
              <p className="text-xs text-[var(--text-secondary)]">{t.settingsSubtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="rounded-lg p-1.5 text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-4 text-sm">
          {/* 1. Appearance & Language */}
          <section className="space-y-3">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              {t.settingsAppearance}
            </h3>

            <div className="flex items-center justify-between gap-4">
              <span className="font-medium text-[var(--text-primary)]">{t.settingsThemeLabel}</span>
              <div className="flex items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] p-0.5 text-xs font-medium">
                <button
                  type="button"
                  onClick={() => setTheme("light")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
                    theme === "light"
                      ? "bg-[var(--accent-bg)] text-[var(--accent-fg)]"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <Sun className="h-3.5 w-3.5" />
                  <span>{t.themeLight}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTheme("dark")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
                    theme === "dark"
                      ? "bg-[var(--accent-bg)] text-[var(--accent-fg)]"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <Moon className="h-3.5 w-3.5" />
                  <span>{t.themeDark}</span>
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-4">
              <span className="font-medium text-[var(--text-primary)]">
                {t.settingsLanguageLabel}
              </span>
              <div className="flex items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] p-0.5 text-xs font-medium">
                <button
                  type="button"
                  onClick={() => setLanguage("en")}
                  className={`rounded-lg px-3 py-1.5 transition ${
                    language === "en"
                      ? "bg-[var(--accent-bg)] text-[var(--accent-fg)]"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  English
                </button>
                <button
                  type="button"
                  onClick={() => setLanguage("km")}
                  className={`rounded-lg px-3 py-1.5 transition ${
                    language === "km"
                      ? "bg-[var(--accent-bg)] text-[var(--accent-fg)]"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  ភាសាខ្មែរ
                </button>
              </div>
            </div>
          </section>

          {/* 2. Chat Behavior */}
          <section className="space-y-3 border-t border-[var(--border-subtle)] pt-5">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              {t.settingsChatBehavior}
            </h3>

            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="font-medium text-[var(--text-primary)]">
                  {t.settingsKeepBgLabel}
                </div>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                  {t.settingsKeepBgDesc}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={keepBackgroundChats}
                onClick={() => setKeepBackgroundChats(!keepBackgroundChats)}
                className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full transition ${
                  keepBackgroundChats ? "bg-emerald-500" : "bg-[var(--border-strong)]"
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
                    keepBackgroundChats ? "translate-x-6" : "translate-x-1"
                  }`}
                />
              </button>
            </div>

            <div className="flex items-center justify-between gap-4">
              <span className="font-medium text-[var(--text-primary)]">
                {t.settingsDefaultModeLabel}
              </span>
              <div className="flex flex-wrap items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] p-0.5 text-xs font-medium">
                {modeOptions.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setDefaultMode(opt.id);
                      onDefaultModeApplied(opt.id);
                    }}
                    className={`rounded-lg px-2.5 py-1.5 transition ${
                      defaultMode === opt.id
                        ? "bg-[var(--accent-bg)] text-[var(--accent-fg)]"
                        : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* 3. RAG Retrieval */}
          <section className="space-y-4 border-t border-[var(--border-subtle)] pt-5">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              {t.settingsRagSection}
            </h3>

            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="rag-topk" className="font-medium text-[var(--text-primary)]">
                  {t.settingsTopKLabel}
                </label>
                <span className="rounded-md bg-[var(--bg-hover)] px-2 py-0.5 text-xs font-semibold text-[var(--text-primary)]">
                  {topK}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{t.settingsTopKDesc}</p>
              <input
                id="rag-topk"
                type="range"
                min={1}
                max={10}
                step={1}
                value={topK}
                onChange={(e) => setTopK(Number(e.target.value))}
                className="mt-2 w-full accent-[var(--text-primary)]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="rag-minscore" className="font-medium text-[var(--text-primary)]">
                  {t.settingsMinScoreLabel}
                </label>
                <span className="rounded-md bg-[var(--bg-hover)] px-2 py-0.5 text-xs font-semibold text-[var(--text-primary)]">
                  {minScore.toFixed(2)}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                {t.settingsMinScoreDesc}
              </p>
              <input
                id="rag-minscore"
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={minScore}
                onChange={(e) => setMinScore(Number(e.target.value))}
                className="mt-2 w-full accent-[var(--text-primary)]"
              />
            </div>
          </section>

          {/* 4. Ollama & Model Manager */}
          <section className="space-y-3.5 border-t border-[var(--border-subtle)] pt-5">
            <div className="flex items-center justify-between">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                {t.settingsOllamaSection}
              </h3>
              <button
                type="button"
                onClick={() => void handleRefresh()}
                disabled={refreshing}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                <RefreshCw className={`h-3 w-3 ${refreshing ? "animate-spin" : ""}`} />
                <span>{t.settingsRefreshStatus}</span>
              </button>
            </div>

            <div className="flex items-center justify-between gap-4">
              <span className="shrink-0 font-medium text-[var(--text-primary)]">
                {t.selectModel}
              </span>
              <div className="w-60 max-w-full">
                <ModelSelector
                  models={models}
                  selectedModel={selectedModel}
                  onSelectModel={onSelectModel}
                  ollamaReachable={Boolean(health?.ollama_reachable)}
                  direction="up"
                  align="right"
                />
              </div>
            </div>

            {/* Pull Ollama model in background with live progress */}
            <form onSubmit={(e) => void handlePullSubmit(e)} className="flex gap-2">
              <input
                type="text"
                value={customModel}
                onChange={(e) => setCustomModel(e.target.value)}
                placeholder={t.settingsPullCustomPlaceholder}
                disabled={!health?.ollama_reachable || submittingPull}
                className="min-w-0 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--border-strong)] disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={!customModel.trim() || !health?.ollama_reachable || submittingPull}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[var(--accent-bg)] px-3.5 py-2 text-xs font-medium text-[var(--accent-fg)] transition hover:opacity-85 disabled:opacity-40"
              >
                {submittingPull ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                <span>{t.pullModel}</span>
              </button>
            </form>

            {/* Quick-pull suggestions */}
            {health?.ollama_reachable && suggestedToPull.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-[var(--text-muted)]">{t.settingsQuickPull}:</span>
                {suggestedToPull.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => void onStartPullModel(tag)}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-main)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                  >
                    + {tag}
                  </button>
                ))}
              </div>
            )}

            {/* Live background pull progress bars */}
            {pullJobs.length > 0 && (
              <div className="space-y-2">
                {pullJobs.map((job) => (
                  <div
                    key={job.model}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] p-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-1.5 font-medium text-[var(--text-primary)]">
                        {job.state === "pulling" ? (
                          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-emerald-500" />
                        ) : job.state === "done" ? (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                        ) : job.state === "cancelled" ? (
                          <X className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                        ) : (
                          <AlertCircle className="h-3.5 w-3.5 shrink-0 text-rose-500" />
                        )}
                        <span className="truncate">{job.model}</span>
                      </span>

                      <div className="flex shrink-0 items-center gap-2">
                        <span className="text-[11px] text-[var(--text-muted)]">
                          {job.state === "pulling"
                            ? job.total > 0
                              ? `${Math.round(job.percent)}% · ${formatMB(job.completed)} / ${formatMB(job.total)}`
                              : job.status
                            : job.state === "done"
                              ? t.installed
                              : job.state === "cancelled"
                                ? t.settingsPullCancelled
                                : "Error"}
                        </span>

                        {job.state === "pulling" && (
                          <button
                            type="button"
                            disabled={cancellingModel === job.model}
                            onClick={() => void handleCancelPull(job.model)}
                            aria-label={`${t.settingsCancelPull} ${job.model}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-500/25 bg-rose-500/10 px-2 py-0.5 text-[11px] font-medium text-rose-600 transition hover:bg-rose-500/20 disabled:opacity-50 dark:text-rose-400"
                          >
                            {cancellingModel === job.model ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <X className="h-3 w-3" />
                            )}
                            <span>{t.settingsCancelPull}</span>
                          </button>
                        )}

                        {job.state === "cancelled" && health?.ollama_reachable && (
                          <button
                            type="button"
                            onClick={() => void onStartPullModel(job.model)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                          >
                            <Download className="h-3 w-3" />
                            <span>{t.retry}</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {job.state === "pulling" && (
                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--border-subtle)]">
                        <div
                          className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                          style={{ width: `${Math.max(4, Math.min(100, job.percent))}%` }}
                        />
                      </div>
                    )}

                    {job.state === "error" && job.error && (
                      <p className="mt-1 text-[11px] text-rose-500">{job.error}</p>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Installed models list with delete */}
            {installedModels.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-medium text-[var(--text-muted)]">
                  {t.settingsInstalledModels} ({installedModels.length})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {installedModels.map((modelId) => (
                    <div
                      key={modelId}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] px-2.5 py-1 text-xs"
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                      <span className="font-medium text-[var(--text-primary)]">{modelId}</span>
                      <button
                        type="button"
                        disabled={deletingModel === modelId}
                        onClick={() => void handleDelete(modelId)}
                        title={t.settingsDeleteModel}
                        aria-label={`${t.settingsDeleteModel} ${modelId}`}
                        className="rounded p-0.5 text-[var(--text-muted)] transition hover:bg-rose-500/15 hover:text-rose-500 disabled:opacity-40"
                      >
                        {deletingModel === modelId ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Trash2 className="h-3 w-3" />
                        )}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* System info box */}
            <div className="space-y-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] p-3 text-xs text-[var(--text-secondary)]">
              <div className="flex items-center justify-between">
                <span>Ollama</span>
                <span className="flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      backendError
                        ? "bg-rose-500"
                        : health?.ollama_reachable
                          ? "bg-emerald-500"
                          : "bg-amber-500"
                    }`}
                  />
                  {backendError
                    ? t.backendOffline
                    : health?.ollama_reachable
                      ? t.ollamaOnline
                      : t.ollamaOffline}
                </span>
              </div>
              {health && (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <span>Vector DB</span>
                    <span className="flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                      <span
                        className={`h-2 w-2 rounded-full ${
                          health.vector_db === "qdrant"
                            ? health.qdrant_reachable
                              ? "bg-emerald-500"
                              : "bg-rose-500"
                            : "bg-sky-500"
                        }`}
                      />
                      {health.vector_db === "qdrant" ? "Qdrant" : "Local Index"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span>{t.settingsEmbeddingModel}</span>
                    <span className="truncate font-mono text-[11px] text-[var(--text-primary)]">
                      {health.embedding_model}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>{t.documents}</span>
                    <span className="font-medium text-[var(--text-primary)]">
                      {health.document_count} PDF · {health.chunk_count} {t.chunks}
                    </span>
                  </div>
                </>
              )}
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-[var(--border-subtle)] px-5 py-3.5">
          <button
            type="button"
            onClick={() => {
              resetSettings();
              onDefaultModeApplied("auto");
            }}
            className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{t.settingsResetDefaults}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-[var(--accent-bg)] px-4 py-1.5 text-xs font-semibold text-[var(--accent-fg)] transition hover:opacity-85"
          >
            {t.settingsClose}
          </button>
        </div>
      </div>
    </div>
  );
}
