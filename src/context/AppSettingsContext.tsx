"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { TRANSLATIONS, type TranslationDict } from "@/lib/i18n";
import type { ChatMode, Language, Theme } from "@/lib/types";

export const DEFAULT_PREFS = {
  keepBackgroundChats: true,
  defaultMode: "auto" as ChatMode,
  topK: 4,
  minScore: 0.76,
};

interface AppSettingsContextValue {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
  language: Language;
  setLanguage: (lang: Language) => void;
  keepBackgroundChats: boolean;
  setKeepBackgroundChats: (enabled: boolean) => void;
  defaultMode: ChatMode;
  setDefaultMode: (mode: ChatMode) => void;
  topK: number;
  setTopK: (val: number) => void;
  minScore: number;
  setMinScore: (val: number) => void;
  resetSettings: () => void;
  t: TranslationDict;
}

const AppSettingsContext = createContext<AppSettingsContextValue | null>(null);

const THEME_KEY = "rag-studio-theme";
const LANG_KEY = "rag-studio-lang";
const PREFS_KEY = "rag-studio-prefs";

export function AppSettingsProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<Theme>("dark");
  const [language, setLanguageState] = useState<Language>("en");
  const [keepBackgroundChats, setKeepBackgroundChats] = useState<boolean>(
    DEFAULT_PREFS.keepBackgroundChats,
  );
  const [defaultMode, setDefaultMode] = useState<ChatMode>(DEFAULT_PREFS.defaultMode);
  const [topK, setTopK] = useState<number>(DEFAULT_PREFS.topK);
  const [minScore, setMinScore] = useState<number>(DEFAULT_PREFS.minScore);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const storedTheme = localStorage.getItem(THEME_KEY);
    if (storedTheme === "light" || storedTheme === "dark") {
      setThemeState(storedTheme);
    } else if (window.matchMedia("(prefers-color-scheme: light)").matches) {
      setThemeState("light");
    }

    const storedLang = localStorage.getItem(LANG_KEY);
    if (storedLang === "en" || storedLang === "km") {
      setLanguageState(storedLang);
    }

    try {
      const rawPrefs = localStorage.getItem(PREFS_KEY);
      if (rawPrefs) {
        const parsed = JSON.parse(rawPrefs) as Partial<typeof DEFAULT_PREFS>;
        if (typeof parsed.keepBackgroundChats === "boolean") {
          setKeepBackgroundChats(parsed.keepBackgroundChats);
        }
        if (
          parsed.defaultMode === "auto" ||
          parsed.defaultMode === "rag" ||
          parsed.defaultMode === "general" ||
          parsed.defaultMode === "code_review"
        ) {
          setDefaultMode(parsed.defaultMode);
        }
        if (typeof parsed.topK === "number" && parsed.topK >= 1 && parsed.topK <= 10) {
          setTopK(Math.round(parsed.topK));
        }
        if (typeof parsed.minScore === "number" && parsed.minScore >= 0 && parsed.minScore <= 1) {
          setMinScore(Number(parsed.minScore.toFixed(2)));
        }
      }
    } catch {
      // ignore invalid stored JSON
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", theme === "dark");
    root.dataset.theme = theme;
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = language;
    localStorage.setItem(LANG_KEY, language);
  }, [language]);

  useEffect(() => {
    if (!hydrated) return;
    localStorage.setItem(
      PREFS_KEY,
      JSON.stringify({ keepBackgroundChats, defaultMode, topK, minScore }),
    );
  }, [hydrated, keepBackgroundChats, defaultMode, topK, minScore]);

  const setTheme = (next: Theme) => setThemeState(next);
  const toggleTheme = () => setThemeState((prev) => (prev === "dark" ? "light" : "dark"));
  const setLanguage = (next: Language) => setLanguageState(next);

  const resetSettings = () => {
    setKeepBackgroundChats(DEFAULT_PREFS.keepBackgroundChats);
    setDefaultMode(DEFAULT_PREFS.defaultMode);
    setTopK(DEFAULT_PREFS.topK);
    setMinScore(DEFAULT_PREFS.minScore);
  };

  return (
    <AppSettingsContext.Provider
      value={{
        theme,
        setTheme,
        toggleTheme,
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
        t: TRANSLATIONS[language],
      }}
    >
      {children}
    </AppSettingsContext.Provider>
  );
}

export function useAppSettings(): AppSettingsContextValue {
  const ctx = useContext(AppSettingsContext);
  if (!ctx) {
    throw new Error("useAppSettings must be used inside AppSettingsProvider");
  }
  return ctx;
}
