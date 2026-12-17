"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, RefreshCw, WifiOff, X } from "lucide-react";
import { ChatInput } from "@/components/ChatInput";
import { ChatView } from "@/components/ChatView";
import { CodeReviewerWorkspace } from "@/components/code-reviewer/CodeReviewerWorkspace";
import { DocumentsView } from "@/components/DocumentsView";
import { Header } from "@/components/Header";
import { FALLBACK_MODELS } from "@/components/ModelSelector";
import { SettingsModal } from "@/components/SettingsModal";
import { Sidebar, type ActiveSection } from "@/components/Sidebar";
import { useAppSettings } from "@/context/AppSettingsContext";
import { ApiError, api, streamChat } from "@/lib/api";
import type {
  AttachedCodeFile,
  ChatMode,
  Conversation,
  DocumentItem,
  HealthResponse,
  Message,
  ModelItem,
  ModelPullJob,
  UploadFileEntry,
} from "@/lib/types";

const SAMPLE_BUGGY_PYTHON = `import sqlite3

API_KEY = "sk-live-hardcoded-demo-key-987654321"

def get_user_orders(db_path: str, username: str, cache=[]):
    conn = sqlite3.connect(db_path)
    try:
        query = "SELECT * FROM orders WHERE username = '" + username + "'"
        rows = conn.execute(query).fetchall()
        cache.extend(rows)
        return rows
    except:
        return []
`;

const EXT_TO_LANG: Record<string, string> = {
  py: "python",
  js: "javascript",
  mjs: "javascript",
  cjs: "javascript",
  ts: "typescript",
  tsx: "tsx",
  jsx: "jsx",
  java: "java",
  go: "go",
  rs: "rust",
  c: "c",
  cpp: "cpp",
  cc: "cpp",
  h: "c",
  hpp: "cpp",
  cs: "csharp",
  php: "php",
  rb: "ruby",
  kt: "kotlin",
  swift: "swift",
  sql: "sql",
  sh: "bash",
  bash: "bash",
  yaml: "yaml",
  yml: "yaml",
  json: "json",
  html: "html",
  css: "css",
  scss: "scss",
  md: "markdown",
  diff: "diff",
  patch: "diff",
};

function inferCodeLanguage(filename: string): string {
  const ext = filename.split(".").pop()?.toLowerCase() ?? "";
  return EXT_TO_LANG[ext] || "text";
}

function isValidChatMode(value: string): value is ChatMode {
  return value === "auto" || value === "rag" || value === "general" || value === "code_review";
}

interface ToastNotice {
  type: "success" | "error";
  text: string;
  retryable?: boolean;
}

interface ActiveStreamEntry {
  controller: AbortController;
  conversationId: number | null;
}

function convKey(id: number): string {
  return `conv-${id}`;
}

export default function HomePage() {
  const { language, keepBackgroundChats, defaultMode, topK, minScore, t } = useAppSettings();

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [activeSection, setActiveSection] = useState<ActiveSection>("chat");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<number | null>(null);
  const [activeChatKey, setActiveChatKey] = useState<string>("new-0");
  const [messagesByKey, setMessagesByKey] = useState<Record<string, Message[]>>({});
  const [selectedDocIdsByKey, setSelectedDocIdsByKey] = useState<Record<string, number[]>>({});
  const [runningKeys, setRunningKeys] = useState<Record<string, number | null>>({});

  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [models, setModels] = useState<ModelItem[]>(FALLBACK_MODELS);
  const [selectedModel, setSelectedModel] = useState("qwen2.5:7b");
  const [mode, setMode] = useState<ChatMode>(defaultMode);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [backendError, setBackendError] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);

  const [input, setInput] = useState("");
  const [attachedCodeFiles, setAttachedCodeFiles] = useState<AttachedCodeFile[]>([]);
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [pullJobs, setPullJobs] = useState<ModelPullJob[]>([]);
  const [notice, setNotice] = useState<ToastNotice | null>(null);
  const completedPullsRef = useRef<Set<string>>(new Set());

  const activeChatKeyRef = useRef<string>(activeChatKey);
  const newChatCounterRef = useRef<number>(1);
  const streamsRef = useRef<Record<string, ActiveStreamEntry>>({});

  useEffect(() => {
    activeChatKeyRef.current = activeChatKey;
  }, [activeChatKey]);

  const currentMessages = messagesByKey[activeChatKey] ?? [];
  const currentSelectedDocIds = useMemo(() => {
    const validIds = new Set(documents.map((d) => d.id));
    return (selectedDocIdsByKey[activeChatKey] ?? []).filter((id) => validIds.has(id));
  }, [documents, selectedDocIdsByKey, activeChatKey]);
  const isCurrentStreaming = activeChatKey in runningKeys;
  const activeConversationTitle = useMemo(
    () =>
      activeSection === "documents"
        ? t.documents
        : activeSection === "code_reviewer"
          ? t.openCodeReviewerStudio
          : conversations.find((c) => c.id === activeConversationId)?.title,
    [activeSection, conversations, activeConversationId, t.documents, t.openCodeReviewerStudio],
  );

  const runningConversationIds = useMemo(
    () =>
      Object.values(runningKeys).filter(
        (id): id is number => typeof id === "number",
      ),
    [runningKeys],
  );

  const showNotice = useCallback(
    (type: "success" | "error", text: string, retryable = false) => {
      setNotice({ type, text, retryable });
    },
    [],
  );

  const formatUserError = useCallback(
    (err: unknown, fallback?: string): { text: string; retryable: boolean } => {
      if (err instanceof ApiError) {
        if (err.kind === "network") {
          return { text: t.errBackendUnreachable, retryable: true };
        }
        if (err.kind === "ollama_offline") {
          return { text: t.errOllamaOffline, retryable: true };
        }
        if (err.kind === "model_missing") {
          return { text: t.errModelNotPulled, retryable: false };
        }
        return { text: err.message || fallback || t.errGenericChat, retryable: false };
      }
      if (err instanceof Error) {
        const lower = err.message.toLowerCase();
        if (
          lower.includes("failed to fetch") ||
          lower.includes("load failed") ||
          lower.includes("networkerror")
        ) {
          return { text: t.errBackendUnreachable, retryable: true };
        }
        if (lower.includes("connect to ollama")) {
          return { text: t.errOllamaOffline, retryable: true };
        }
        if (lower.includes("not pulled")) {
          return { text: t.errModelNotPulled, retryable: false };
        }
        return { text: err.message, retryable: false };
      }
      return { text: fallback || t.errGenericChat, retryable: false };
    },
    [t],
  );

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 4500);
    return () => clearTimeout(timer);
  }, [notice]);

  const refreshSystemData = useCallback(
    async (announceReconnect = false) => {
      try {
        const [healthRes, modelsRes, docsRes, convsRes] = await Promise.all([
          api.health(),
          api.listModels(),
          api.listDocuments(),
          api.listConversations(),
        ]);
        setHealth(healthRes);
        setModels(modelsRes.models.length > 0 ? modelsRes.models : FALLBACK_MODELS);
        setDocuments(docsRes);
        setConversations(convsRes);
        setBackendError((wasOffline) => {
          if (wasOffline && announceReconnect) {
            showNotice("success", t.reconnectedNotice);
          }
          return false;
        });

        setSelectedModel((prev) => {
          const installed = modelsRes.models.filter((m) => m.installed);
          if (installed.some((m) => m.model_id === prev)) return prev;
          if (installed.length > 0) return installed[0].model_id;
          const exists = modelsRes.models.some((m) => m.model_id === prev);
          return exists ? prev : modelsRes.default_model;
        });
      } catch {
        setBackendError(true);
      }
    },
    [showNotice, t.reconnectedNotice],
  );

  useEffect(() => {
    void refreshSystemData();
  }, [refreshSystemData]);

  // Silently retry connection every 8s while backend is offline
  useEffect(() => {
    if (!backendError) return;
    const interval = setInterval(() => {
      void refreshSystemData(true);
    }, 8000);
    return () => clearInterval(interval);
  }, [backendError, refreshSystemData]);

  // Poll live background model pull jobs while Settings is open or any pull is active
  const hasActivePull = pullJobs.some((j) => j.state === "pulling");
  useEffect(() => {
    if (backendError || (!settingsOpen && !hasActivePull)) return;
    let cancelled = false;

    const poll = async () => {
      try {
        const jobs = await api.getModelPullStatus();
        if (cancelled) return;
        setPullJobs(jobs);

        let newlyCompleted = false;
        for (const job of jobs) {
          if (job.state === "done" && !completedPullsRef.current.has(job.model)) {
            completedPullsRef.current.add(job.model);
            newlyCompleted = true;
            showNotice("success", t.settingsModelReadyNotice(job.model));
          }
        }
        if (newlyCompleted) {
          await refreshSystemData(false);
        }
      } catch {
        // ignore transient poll errors
      }
    };

    void poll();
    if (!hasActivePull) return;
    const timer = setInterval(() => void poll(), 1500);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [backendError, settingsOpen, hasActivePull, refreshSystemData, showNotice, t]);

  const handleStartPullModel = async (modelId: string) => {
    completedPullsRef.current.delete(modelId);
    try {
      const job = await api.pullModel(modelId);
      setPullJobs((prev) => [job, ...prev.filter((j) => j.model !== job.model)]);
    } catch (err) {
      const formatted = formatUserError(err, "Failed to start model download.");
      showNotice("error", formatted.text, formatted.retryable);
    }
  };

  const handleCancelPullModel = async (modelId: string) => {
    try {
      const job = await api.cancelModelPull(modelId);
      setPullJobs((prev) => [job, ...prev.filter((j) => j.model !== job.model)]);
      showNotice("success", t.settingsPullCancelledNotice(modelId));
    } catch (err) {
      const formatted = formatUserError(err, "Failed to cancel model download.");
      showNotice("error", formatted.text, formatted.retryable);
    }
  };

  const handleDeleteModel = async (modelId: string) => {
    try {
      await api.deleteModel(modelId);
      setPullJobs((prev) => prev.filter((j) => j.model !== modelId));
      await refreshSystemData(false);
      showNotice("success", t.settingsModelDeletedNotice(modelId));
    } catch (err) {
      const formatted = formatUserError(err, "Failed to delete model.");
      showNotice("error", formatted.text, formatted.retryable);
    }
  };

  const handleManualReconnect = async () => {
    setReconnecting(true);
    try {
      await refreshSystemData(true);
    } finally {
      setReconnecting(false);
    }
  };

  useEffect(() => {
    setMode(defaultMode);
  }, [defaultMode]);

  const stopStreamForKey = useCallback((key: string) => {
    const entry = streamsRef.current[key];
    if (!entry) return;
    entry.controller.abort();
    delete streamsRef.current[key];
    setRunningKeys((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, []);

  const handleSelectConversation = async (id: number) => {
    const previousKey = activeChatKeyRef.current;
    const targetKey = convKey(id);
    if (!keepBackgroundChats && previousKey !== targetKey) {
      stopStreamForKey(previousKey);
    }

    setActiveSection("chat");
    setActiveConversationId(id);
    setActiveChatKey(targetKey);
    activeChatKeyRef.current = targetKey;
    const selectedConv = conversations.find((c) => c.id === id);
    if (selectedConv && isValidChatMode(selectedConv.mode)) {
      setMode(selectedConv.mode);
    }

    // If this conversation is already streaming live in memory, keep its live messages
    if (streamsRef.current[targetKey]) {
      return;
    }

    try {
      const msgs = await api.getMessages(id);
      // Avoid overwriting if a stream started for this conversation while fetching
      if (!streamsRef.current[targetKey]) {
        setMessagesByKey((prev) => ({ ...prev, [targetKey]: msgs }));
      }
    } catch (err) {
      showNotice("error", err instanceof Error ? err.message : "Failed to load conversation.");
    }
  };

  const handleNewChat = () => {
    if (!keepBackgroundChats) {
      stopStreamForKey(activeChatKeyRef.current);
    }
    const nextKey = `new-${newChatCounterRef.current++}`;
    setActiveSection("chat");
    setActiveConversationId(null);
    setActiveChatKey(nextKey);
    activeChatKeyRef.current = nextKey;
    setMode(defaultMode);
    setInput("");
    setAttachedCodeFiles([]);
  };

  const handleAddCodeFiles = async (files: File[]) => {
    if (files.length === 0) return;
    const added: AttachedCodeFile[] = [];
    for (const file of files.slice(0, 5)) {
      try {
        const text = await file.text();
        if (text.includes("\u0000")) {
          showNotice("error", t.codeFileReadError);
          continue;
        }
        const trimmed = text.length > 12000 ? `${text.slice(0, 12000)}\n# ... (truncated)` : text;
        added.push({
          id: `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          filename: file.name,
          content: trimmed,
          language: inferCodeLanguage(file.name),
          lineCount: Math.max(1, trimmed.split(/\r?\n/).length),
        });
      } catch {
        showNotice("error", t.codeFileReadError);
      }
    }
    if (added.length > 0) {
      setAttachedCodeFiles((prev) => [...prev, ...added].slice(0, 5));
      setMode("code_review");
    }
  };

  const handleRemoveCodeFile = (id: string) => {
    setAttachedCodeFiles((prev) => prev.filter((item) => item.id !== id));
  };

  const handleLoadSampleCode = () => {
    setMode("code_review");
    setAttachedCodeFiles([
      {
        id: `sample-${Date.now()}`,
        filename: "orders_service.py",
        content: SAMPLE_BUGGY_PYTHON,
        language: "python",
        lineCount: SAMPLE_BUGGY_PYTHON.trim().split("\n").length,
      },
    ]);
    setInput(
      language === "km"
        ? "សូមត្រួតពិនិត្យកូដនេះរកបញ្ហាសុវត្ថិភាព និងកំហុស។"
        : "Review this code for security vulnerabilities and bugs.",
    );
  };

  const handleAskWithDocs = (docIds: number[]) => {
    if (!keepBackgroundChats) {
      stopStreamForKey(activeChatKeyRef.current);
    }
    const nextKey = `new-${newChatCounterRef.current++}`;
    setActiveSection("chat");
    setActiveConversationId(null);
    setActiveChatKey(nextKey);
    activeChatKeyRef.current = nextKey;
    setSelectedDocIdsByKey((prev) => ({ ...prev, [nextKey]: docIds }));
    setMode("rag");
    setInput("");
  };

  const handleRenameConversation = async (id: number, title: string) => {
    try {
      const updated = await api.renameConversation(id, title);
      setConversations((prev) => prev.map((c) => (c.id === id ? updated : c)));
    } catch (err) {
      showNotice("error", err instanceof Error ? err.message : "Failed to rename conversation.");
    }
  };

  const handleDeleteConversation = async (id: number) => {
    const targetKey = convKey(id);
    // Abort only the deleted conversation's stream if it was running
    if (streamsRef.current[targetKey]) {
      streamsRef.current[targetKey].controller.abort();
      delete streamsRef.current[targetKey];
      setRunningKeys((prev) => {
        const next = { ...prev };
        delete next[targetKey];
        return next;
      });
    }

    try {
      await api.deleteConversation(id);
      setConversations((prev) => prev.filter((c) => c.id !== id));
      setMessagesByKey((prev) => {
        const next = { ...prev };
        delete next[targetKey];
        return next;
      });
      if (activeConversationId === id) {
        const nextKey = `new-${newChatCounterRef.current++}`;
        setActiveConversationId(null);
        setActiveChatKey(nextKey);
        activeChatKeyRef.current = nextKey;
      }
    } catch (err) {
      showNotice("error", err instanceof Error ? err.message : "Failed to delete conversation.");
    }
  };

  const handleUploadPdfs = async (entries: UploadFileEntry[], fromFolder = false) => {
    if (entries.length === 0) return;

    // When uploading a folder, automatically keep only PDF files inside it
    const filtered = fromFolder
      ? entries.filter((item) => item.file.name.toLowerCase().endsWith(".pdf"))
      : entries;

    if (filtered.length === 0) {
      showNotice("error", t.noPdfsInFolder);
      return;
    }

    setUploadingPdf(true);
    try {
      if (filtered.length === 1) {
        const doc = await api.uploadDocument(filtered[0].file, filtered[0].folderName);
        await refreshSystemData();
        if (doc.already_indexed) {
          showNotice("success", t.alreadyIndexed);
        } else {
          showNotice("success", t.uploadSuccess(doc.filename, doc.chunk_count));
        }
      } else {
        // Upload in safe chunks of 20 so large folders with 50+ PDFs work smoothly
        const uploadedAll: DocumentItem[] = [];
        const errorsAll: { filename: string; detail: string }[] = [];
        const BATCH_SIZE = 20;

        for (let i = 0; i < filtered.length; i += BATCH_SIZE) {
          const chunk = filtered.slice(i, i + BATCH_SIZE);
          const result = await api.uploadDocumentsBatch(chunk);
          uploadedAll.push(...result.uploaded);
          errorsAll.push(...result.errors);
        }

        await refreshSystemData();
        const newCount = uploadedAll.filter((d) => !d.already_indexed).length;
        if (errorsAll.length > 0 && uploadedAll.length === 0) {
          showNotice("error", errorsAll.map((e) => `${e.filename}: ${e.detail}`).join(" | "));
        } else if (errorsAll.length > 0) {
          showNotice(
            "error",
            `${t.uploadBatchSuccess(uploadedAll.length)} (${errorsAll.length} failed: ${errorsAll[0].filename})`,
          );
        } else if (newCount === 0) {
          showNotice("success", t.alreadyIndexed);
        } else {
          showNotice("success", t.uploadBatchSuccess(newCount));
        }
      }
    } catch (err) {
      const formatted = formatUserError(err, t.uploadError);
      showNotice("error", formatted.text, formatted.retryable);
    } finally {
      setUploadingPdf(false);
    }
  };

  const handleDeleteDocument = async (doc: DocumentItem) => {
    try {
      await api.deleteDocument(doc.id);
      setDocuments((prev) => prev.filter((d) => d.id !== doc.id));
      const healthRes = await api.health();
      setHealth(healthRes);
      showNotice("success", t.deleteDocSuccess(doc.filename));
    } catch (err) {
      const formatted = formatUserError(err, t.deleteDocError);
      showNotice("error", formatted.text, formatted.retryable);
    }
  };

  const handleDeleteFolder = async (folderName: string, docs: DocumentItem[]) => {
    try {
      for (const doc of docs) {
        await api.deleteDocument(doc.id);
      }
      const deletedIds = new Set(docs.map((d) => d.id));
      setDocuments((prev) => prev.filter((d) => !deletedIds.has(d.id)));
      const healthRes = await api.health();
      setHealth(healthRes);
      showNotice("success", t.deleteFolderSuccess(folderName, docs.length));
    } catch (err) {
      const formatted = formatUserError(err, t.deleteDocError);
      showNotice("error", formatted.text, formatted.retryable);
    }
  };

  const handleFeedback = async (messageId: number, value: -1 | 0 | 1) => {
    const key = activeChatKeyRef.current;
    setMessagesByKey((prev) => ({
      ...prev,
      [key]: (prev[key] ?? []).map((m) => (m.id === messageId ? { ...m, feedback: value } : m)),
    }));
    try {
      await api.setFeedback(messageId, value);
    } catch {
      // ignore
    }
  };

  const sendMessage = async (overrideText?: string) => {
    const initialKey = activeChatKeyRef.current;

    const filesToSend = overrideText !== undefined ? [] : attachedCodeFiles;
    const rawUserText = (overrideText ?? input).trim();
    if (!rawUserText && filesToSend.length === 0) return;

    // If the current chat is still thinking/streaming, stop it cleanly before sending the new message
    if (streamsRef.current[initialKey]) {
      stopStreamForKey(initialKey);
      setMessagesByKey((prev) => ({
        ...prev,
        [initialKey]: (prev[initialKey] ?? []).filter(
          (m) => !(m.role === "assistant" && m.id < 0 && !m.content.trim()),
        ),
      }));
    }

    const effectiveMode: ChatMode = filesToSend.length > 0 ? "code_review" : mode;
    if (effectiveMode !== mode) {
      setMode(effectiveMode);
    }

    let prompt = rawUserText;
    if (filesToSend.length > 0) {
      const header =
        rawUserText ||
        (language === "km"
          ? "សូមត្រួតពិនិត្យកូដខាងក្រោមនេះ។"
          : "Please review the attached code.");
      const codeBlocks = filesToSend.map(
        (f) => `**File: ${f.filename}**\n\`\`\`${f.language}\n${f.content.trimEnd()}\n\`\`\``,
      );
      prompt = `${header}\n\n${codeBlocks.join("\n\n")}`;
      if (prompt.length > 15500) {
        prompt = `${prompt.slice(0, 15450)}\n...\n\`\`\``;
      }
    }

    const initialConversationId = activeConversationId;
    setInput("");
    if (filesToSend.length > 0) {
      setAttachedCodeFiles([]);
    }

    let streamKey = initialKey;
    const tempUserId = -Date.now();
    const tempAssistantId = tempUserId - 1;
    const nowIso = new Date().toISOString();

    const optimisticUser: Message = {
      id: tempUserId,
      conversation_id: initialConversationId ?? 0,
      role: "user",
      content: prompt,
      answer_mode: "",
      model_used: "",
      sources: [],
      top_score: 0,
      latency_ms: 0,
      feedback: 0,
      created_at: nowIso,
    };

    const optimisticAssistant: Message = {
      id: tempAssistantId,
      conversation_id: initialConversationId ?? 0,
      role: "assistant",
      content: "",
      answer_mode: "",
      model_used: selectedModel,
      sources: [],
      top_score: 0,
      latency_ms: 0,
      feedback: 0,
      created_at: nowIso,
    };

    setMessagesByKey((prev) => ({
      ...prev,
      [streamKey]: [...(prev[streamKey] ?? []), optimisticUser, optimisticAssistant],
    }));

    const controller = new AbortController();
    streamsRef.current[streamKey] = {
      controller,
      conversationId: initialConversationId,
    };
    setRunningKeys((prev) => ({ ...prev, [streamKey]: initialConversationId }));

    try {
      await streamChat({
        conversation_id: initialConversationId,
        message: prompt,
        model: selectedModel,
        mode: effectiveMode,
        language,
        top_k: topK,
        min_score: minScore,
        doc_ids: currentSelectedDocIds.length > 0 ? currentSelectedDocIds : undefined,
        signal: controller.signal,
        onMeta: (meta) => {
          if (controller.signal.aborted) return;
          const resolvedKey = convKey(meta.conversation_id);
          const previousKey = streamKey;
          streamKey = resolvedKey;

          // Migrate active stream tracking from temporary "new-N" key to "conv-ID"
          if (previousKey !== resolvedKey) {
            const entry = streamsRef.current[previousKey];
            if (entry) {
              delete streamsRef.current[previousKey];
              streamsRef.current[resolvedKey] = {
                ...entry,
                conversationId: meta.conversation_id,
              };
            }
            setRunningKeys((prev) => {
              const next = { ...prev };
              delete next[previousKey];
              next[resolvedKey] = meta.conversation_id;
              return next;
            });

            // Carry per-chat document scope over from temporary key to saved conversation key
            setSelectedDocIdsByKey((prev) => {
              if (!prev[previousKey]) return prev;
              const next = { ...prev, [resolvedKey]: prev[previousKey] };
              delete next[previousKey];
              return next;
            });

            // Only update active view if the user is still looking at this exact chat
            if (activeChatKeyRef.current === previousKey) {
              setActiveConversationId(meta.conversation_id);
              setActiveChatKey(resolvedKey);
              activeChatKeyRef.current = resolvedKey;
            }
          } else {
            if (streamsRef.current[resolvedKey]) {
              streamsRef.current[resolvedKey].conversationId = meta.conversation_id;
            }
            setRunningKeys((prev) => ({ ...prev, [resolvedKey]: meta.conversation_id }));
          }

          // Update messages under the resolved conversation key
          setMessagesByKey((prev) => {
            const sourceList = prev[previousKey] ?? prev[resolvedKey] ?? [];
            const updatedList = sourceList.map((m) => {
              if (m.id === tempUserId) return meta.user_message;
              if (m.id === tempAssistantId) {
                return {
                  ...m,
                  conversation_id: meta.conversation_id,
                  answer_mode: meta.answer_mode,
                  model_used: meta.model_used,
                  sources: meta.sources,
                };
              }
              return m;
            });
            const next = { ...prev, [resolvedKey]: updatedList };
            if (previousKey !== resolvedKey) {
              delete next[previousKey];
            }
            return next;
          });

          // Immediately show/move this conversation in the sidebar so the user sees it running
          setConversations((prev) => {
            const existing = prev.find((c) => c.id === meta.conversation_id);
            const now = new Date().toISOString();
            const convEntry: Conversation = existing
              ? { ...existing, title: meta.conversation_title, updated_at: now }
              : {
                  id: meta.conversation_id,
                  title: meta.conversation_title,
                  mode: effectiveMode,
                  created_at: now,
                  updated_at: now,
                  message_count: 1,
                };
            return [convEntry, ...prev.filter((c) => c.id !== meta.conversation_id)];
          });
        },
        onToken: (token) => {
          if (controller.signal.aborted) return;
          const targetKey = streamKey;
          setMessagesByKey((prev) => ({
            ...prev,
            [targetKey]: (prev[targetKey] ?? []).map((m) =>
              m.id === tempAssistantId ? { ...m, content: m.content + token } : m,
            ),
          }));
        },
        onDone: (assistantMessage) => {
          if (controller.signal.aborted) return;
          const targetKey = streamKey;
          setMessagesByKey((prev) => ({
            ...prev,
            [targetKey]: (prev[targetKey] ?? []).map((m) =>
              m.id === tempAssistantId ? assistantMessage : m,
            ),
          }));
          void api.listConversations().then(setConversations).catch(() => undefined);
        },
        onError: (detail) => {
          if (controller.signal.aborted) return;
          const targetKey = streamKey;
          const formatted = formatUserError(new Error(detail), t.errGenericChat);
          showNotice("error", formatted.text, formatted.retryable);
          setMessagesByKey((prev) => ({
            ...prev,
            [targetKey]: (prev[targetKey] ?? []).filter((m) => m.id !== tempAssistantId),
          }));
        },
      });
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        const targetKey = streamKey;
        const formatted = formatUserError(err, t.errGenericChat);
        if (err instanceof ApiError && err.kind === "network") {
          setBackendError(true);
        }
        showNotice("error", formatted.text, formatted.retryable);
        // Remove unfinished optimistic pair and restore the prompt so user doesn't lose what they typed
        setMessagesByKey((prev) => ({
          ...prev,
          [targetKey]: (prev[targetKey] ?? []).filter(
            (m) => m.id !== tempAssistantId && m.id !== tempUserId,
          ),
        }));
        if (activeChatKeyRef.current === targetKey) {
          setInput(rawUserText);
          if (filesToSend.length > 0) {
            setAttachedCodeFiles(filesToSend);
          }
        }
      }
    } finally {
      const finalKey = streamKey;
      if (streamsRef.current[finalKey]?.controller === controller) {
        delete streamsRef.current[finalKey];
        setRunningKeys((prev) => {
          const next = { ...prev };
          delete next[finalKey];
          return next;
        });
      }
    }
  };

  const handleStop = () => {
    stopStreamForKey(activeChatKeyRef.current);
  };

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-[var(--bg-main)] text-[var(--text-primary)]">
      <Sidebar
        open={sidebarOpen}
        onCloseMobile={() => {
          if (typeof window !== "undefined" && window.innerWidth < 768) {
            setSidebarOpen(false);
          }
        }}
        activeSection={activeSection}
        onChangeSection={setActiveSection}
        documentCount={documents.length}
        conversations={conversations}
        activeConversationId={activeConversationId}
        runningConversationIds={runningConversationIds}
        onNewChat={handleNewChat}
        onSelectConversation={handleSelectConversation}
        onRenameConversation={handleRenameConversation}
        onDeleteConversation={handleDeleteConversation}
        health={health}
        backendError={backendError}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <main className="relative flex min-w-0 flex-1 flex-col">
        <Header
          onToggleSidebar={() => setSidebarOpen((o) => !o)}
          title={activeConversationTitle}
          onOpenSettings={() => setSettingsOpen(true)}
        />

        {/* Calm inline offline banner with Retry button */}
        {backendError && (
          <div className="shrink-0 border-b border-amber-500/20 bg-amber-500/8 px-4 py-2.5">
            <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2.5">
                <WifiOff className="h-4 w-4 shrink-0 text-amber-500" />
                <div>
                  <span className="font-semibold text-[var(--text-primary)]">
                    {t.backendBannerTitle}
                  </span>
                  <span className="ml-1.5 text-[var(--text-secondary)]">
                    {t.backendBannerDesc}
                  </span>
                </div>
              </div>
              <button
                type="button"
                disabled={reconnecting}
                onClick={() => void handleManualReconnect()}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-amber-500/30 bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)] disabled:opacity-60"
              >
                <RefreshCw className={`h-3 w-3 ${reconnecting ? "animate-spin" : ""}`} />
                <span>{reconnecting ? t.retrying : t.retry}</span>
              </button>
            </div>
          </div>
        )}

        {/* Floating subtle toast notification */}
        {notice && (
          <div className="pointer-events-auto fixed top-16 right-4 z-50 flex max-w-md items-start gap-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 text-xs shadow-xl">
            {notice.type === "success" ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
            )}
            <div className="min-w-0 flex-1 space-y-2">
              <p className="leading-relaxed font-medium text-[var(--text-primary)]">
                {notice.text}
              </p>
              {notice.retryable && (
                <button
                  type="button"
                  onClick={() => {
                    setNotice(null);
                    void handleManualReconnect();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-main)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
                >
                  <RefreshCw className="h-3 w-3" />
                  <span>{t.retry}</span>
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label="Dismiss"
              className="rounded-md p-0.5 text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {activeSection === "documents" ? (
          <DocumentsView
            documents={documents}
            uploadingPdf={uploadingPdf}
            onUploadPdfs={handleUploadPdfs}
            onDeleteDocument={handleDeleteDocument}
            onDeleteFolder={handleDeleteFolder}
            onAskWithDocs={handleAskWithDocs}
          />
        ) : activeSection === "code_reviewer" ? (
          <CodeReviewerWorkspace
            embedded
            onReviewCreated={() => void refreshSystemData(false)}
          />
        ) : (
          <>
            <ChatView
              messages={currentMessages}
              isStreaming={isCurrentStreaming}
              documentCount={
                currentSelectedDocIds.length > 0 ? currentSelectedDocIds.length : documents.length
              }
              mode={mode}
              onSwitchToCodeReview={() => setMode("code_review")}
              onOpenCodeReviewerStudio={() => setActiveSection("code_reviewer")}
              onSelectSuggestion={(prompt) => void sendMessage(prompt)}
              onFeedback={handleFeedback}
            />

            <ChatInput
              value={input}
              onChange={setInput}
              onSend={() => void sendMessage()}
              onStop={handleStop}
              isStreaming={isCurrentStreaming}
              uploadingPdf={uploadingPdf}
              onUploadPdfs={handleUploadPdfs}
              attachedCodeFiles={attachedCodeFiles}
              onAddCodeFiles={handleAddCodeFiles}
              onRemoveCodeFile={handleRemoveCodeFile}
              onLoadSampleCode={handleLoadSampleCode}
              mode={mode}
              onModeChange={setMode}
              models={models}
              selectedModel={selectedModel}
              onSelectModel={setSelectedModel}
              ollamaReachable={Boolean(health?.ollama_reachable)}
              documents={documents}
              selectedDocIds={currentSelectedDocIds}
              onChangeSelectedDocIds={(ids) =>
                setSelectedDocIdsByKey((prev) => ({ ...prev, [activeChatKey]: ids }))
              }
              onOpenDocumentsSection={() => setActiveSection("documents")}
            />
          </>
        )}
      </main>

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        models={models}
        selectedModel={selectedModel}
        onSelectModel={setSelectedModel}
        pullJobs={pullJobs}
        onStartPullModel={handleStartPullModel}
        onCancelPullModel={handleCancelPullModel}
        onDeleteModel={handleDeleteModel}
        health={health}
        backendError={backendError}
        onRefreshSystem={refreshSystemData}
        onDefaultModeApplied={setMode}
      />
    </div>
  );
}
