"use client";

import React, { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { useAppSettings } from "@/context/AppSettingsContext";
import type { ModelItem } from "@/lib/types";

export const FALLBACK_MODELS: ModelItem[] = [
  {
    label: "Gemma 3 1B",
    model_id: "gemma3:1b",
    description_en: "Fast & lightweight — best Khmer & English for cloud",
    description_km: "ស្រាល និងលឿន — ល្អបំផុតសម្រាប់ភាសាខ្មែរ និងអង់គ្លេស",
    installed: false,
    is_curated: true,
  },
  {
    label: "Qwen 2.5 1.5B",
    model_id: "qwen2.5:1.5b",
    description_en: "Strong lightweight reasoning & RAG citations",
    description_km: "ការវិភាគល្អ និងប្រភពយោងច្បាស់ សម្រាប់ម៉ូដែលស្រាល",
    installed: false,
    is_curated: true,
  },
  {
    label: "Qwen 2.5 0.5B",
    model_id: "qwen2.5:0.5b",
    description_en: "Ultra-fast minimal model for quick answers",
    description_km: "លឿនបំផុត សម្រាប់ចម្លើយរហ័ស",
    installed: false,
    is_curated: true,
  },
];

interface ModelSelectorProps {
  models: ModelItem[];
  selectedModel: string;
  onSelectModel: (modelId: string) => void;
  ollamaReachable: boolean;
  direction?: "up" | "down";
  align?: "left" | "right";
  compact?: boolean;
}

export function ModelSelector({
  models,
  selectedModel,
  onSelectModel,
  ollamaReachable,
  direction = "up",
  align = "right",
  compact = false,
}: ModelSelectorProps) {
  const { language, t } = useAppSettings();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const effectiveModels = models.length > 0 ? models : FALLBACK_MODELS;
  const currentModel = effectiveModels.find((m) => m.model_id === selectedModel);

  useEffect(() => {
    const handleOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, []);

  const shortLabel = (currentModel?.label || selectedModel).split("·")[0].trim();

  const popoverPosition =
    direction === "up"
      ? `bottom-full mb-2 ${align === "right" ? "right-0" : "left-0"}`
      : `top-full mt-1.5 ${align === "right" ? "right-0" : "left-0"}`;

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        title={t.selectModel}
        className={`inline-flex items-center gap-1.5 rounded-xl border transition ${
          compact
            ? "border-transparent px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            : "w-full justify-between border-[var(--border-subtle)] bg-[var(--bg-main)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)]"
        }`}
      >
        <span className="flex min-w-0 items-center gap-1.5">
          <span
            className={`h-2 w-2 shrink-0 rounded-full ${
              ollamaReachable && currentModel?.installed
                ? "bg-emerald-500"
                : ollamaReachable
                  ? "bg-sky-500"
                  : "bg-rose-500"
            }`}
          />
          <span className="max-w-[140px] truncate sm:max-w-[180px]">{shortLabel}</span>
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div
          className={`absolute z-50 w-76 max-w-[calc(100vw-2rem)] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 shadow-xl ${popoverPosition}`}
        >
          <div className="flex items-center justify-between px-2.5 py-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              {t.selectModel} (Ollama)
            </span>
            {!ollamaReachable && (
              <span className="rounded-full bg-rose-500/12 px-2 py-0.5 text-[10px] font-medium text-rose-500">
                {t.ollamaOffline}
              </span>
            )}
          </div>

          <div className="max-h-72 space-y-0.5 overflow-y-auto">
            {effectiveModels.map((m) => {
              const isSelected = m.model_id === selectedModel;
              return (
                <button
                  key={m.model_id}
                  type="button"
                  onClick={() => {
                    onSelectModel(m.model_id);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition ${
                    isSelected ? "bg-[var(--bg-hover)]" : "hover:bg-[var(--bg-hover)]/70"
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-sm font-medium text-[var(--text-primary)]">
                      <span className="truncate">{m.label.split("·")[0].trim()}</span>
                      {isSelected && <Check className="h-3.5 w-3.5 shrink-0 text-emerald-500" />}
                    </div>
                    <p className="truncate text-xs text-[var(--text-secondary)]">
                      {language === "km" ? m.description_km : m.description_en}
                    </p>
                  </div>

                  {m.installed && (
                    <span className="shrink-0 rounded-full bg-emerald-500/12 px-2 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                      {t.installed}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
