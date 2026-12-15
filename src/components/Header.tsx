"use client";

import React from "react";
import { Moon, PanelLeft, Settings, Sun } from "lucide-react";
import { useAppSettings } from "@/context/AppSettingsContext";

interface HeaderProps {
  onToggleSidebar: () => void;
  title?: string;
  onOpenSettings: () => void;
}

export function Header({ onToggleSidebar, title, onOpenSettings }: HeaderProps) {
  const { theme, toggleTheme, language, setLanguage, t } = useAppSettings();

  return (
    <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-main)]/90 px-3 backdrop-blur-md sm:px-4">
      {/* Left: sidebar toggle + active chat title */}
      <div className="flex min-w-0 items-center gap-2.5">
        <button
          type="button"
          onClick={onToggleSidebar}
          aria-label={t.toggleSidebar}
          title={t.toggleSidebar}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          <PanelLeft className="h-[18px] w-[18px]" />
        </button>

        <span className="truncate text-sm font-semibold tracking-tight text-[var(--text-primary)]">
          {title || t.brand}
        </span>
      </div>

      {/* Right: Khmer / English switcher + Dark / Light mode toggle + Settings */}
      <div className="flex shrink-0 items-center gap-2">
        <div
          className="flex items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5 text-xs font-medium"
          role="group"
          aria-label="Language"
        >
          <button
            type="button"
            onClick={() => setLanguage("en")}
            className={`rounded-lg px-2.5 py-1 transition ${
              language === "en"
                ? "bg-[var(--accent-bg)] text-[var(--accent-fg)]"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            EN
          </button>
          <button
            type="button"
            onClick={() => setLanguage("km")}
            className={`rounded-lg px-2.5 py-1 transition ${
              language === "km"
                ? "bg-[var(--accent-bg)] text-[var(--accent-fg)]"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            ខ្មែរ
          </button>
        </div>

        <button
          type="button"
          onClick={toggleTheme}
          title={theme === "dark" ? t.themeLight : t.themeDark}
          aria-label={theme === "dark" ? t.themeLight : t.themeDark}
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
        >
          {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          title={t.settings}
          aria-label={t.settings}
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
        >
          <Settings className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
}
