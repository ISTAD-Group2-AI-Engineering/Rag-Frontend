"use client";

import React, { useMemo, useState } from "react";
import type { Components } from "react-markdown";
import { Check, Copy } from "lucide-react";

type TokenKind =
  | "plain"
  | "keyword"
  | "string"
  | "comment"
  | "number"
  | "func"
  | "type"
  | "decorator"
  | "operator";

interface Token {
  kind: TokenKind;
  text: string;
}

const KEYWORDS = new Set([
  // Python / JS / TS / Java / Go / Rust / C / PHP / SQL
  "def", "class", "return", "import", "from", "as", "pass", "break", "continue",
  "if", "elif", "else", "for", "while", "in", "not", "and", "or", "is", "with",
  "try", "except", "finally", "raise", "yield", "lambda", "async", "await",
  "global", "nonlocal", "del", "assert", "match", "case",
  "const", "let", "var", "function", "export", "default", "new", "this", "super",
  "extends", "implements", "interface", "type", "enum", "namespace", "typeof",
  "instanceof", "void", "throw", "catch", "switch", "do", "of", "readonly",
  "public", "private", "protected", "static", "final", "abstract", "override",
  "package", "struct", "impl", "trait", "fn", "pub", "mut", "use", "mod",
  "go", "defer", "chan", "select", "func", "range", "map",
  "SELECT", "FROM", "WHERE", "INSERT", "INTO", "VALUES", "UPDATE", "SET",
  "DELETE", "CREATE", "TABLE", "DROP", "ALTER", "JOIN", "LEFT", "RIGHT",
  "INNER", "OUTER", "ON", "GROUP", "BY", "ORDER", "LIMIT", "AS", "AND", "OR", "NOT",
  "select", "where", "insert", "into", "values", "update", "delete", "create", "table", "join",
]);

const LITERAL_NUMBERS = new Set([
  "True", "False", "None", "true", "false", "null", "undefined", "NaN", "Infinity",
]);

const BUILTIN_TYPES = new Set([
  "str", "int", "float", "bool", "list", "dict", "set", "tuple", "bytes", "any", "object",
  "print", "len", "range", "enumerate", "zip", "open", "sum", "min", "max", "sorted",
  "Exception", "ValueError", "TypeError", "KeyError", "IndexError", "RuntimeError",
  "string", "number", "boolean", "unknown", "never", "Promise", "Array", "Record",
  "Map", "Set", "Error", "Date", "JSON", "Math", "console", "window", "document",
  "fetch", "localStorage", "React", "useState", "useEffect", "useMemo", "useRef",
  "String", "Integer", "Boolean", "List", "Optional", "Result", "Vec", "Option",
]);

const TOKEN_CLASS: Record<TokenKind, string> = {
  plain: "",
  keyword: "tok-keyword",
  string: "tok-string",
  comment: "tok-comment",
  number: "tok-number",
  func: "tok-func",
  type: "tok-type",
  decorator: "tok-decorator",
  operator: "tok-operator",
};

const MASTER_RE =
  /(#[^\n]*|\/\/[^\n]*|\/\*[\s\S]*?\*\/|--[^\n]*)|("""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|(@[A-Za-z_]\w*)|(\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b|\b0x[0-9a-fA-F]+\b)|(\b[A-Za-z_]\w*\b)(?=\s*\()|(\b[A-Za-z_]\w*\b)|([=<>!+\-*/%&|^~?:]+)/g;

function tokenizeLine(line: string, lang: string): Token[] {
  const lowerLang = (lang || "").toLowerCase();
  const tokens: Token[] = [];
  let lastIndex = 0;

  MASTER_RE.lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = MASTER_RE.exec(line)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ kind: "plain", text: line.slice(lastIndex, match.index) });
    }
    const [full, comment, str, decorator, num, fnCall, ident, op] = match;

    if (comment) {
      // Avoid treating CSS hex colors like #fff or C++ #include inconsistently when not comment
      if (comment.startsWith("--") && !["sql", "lua", "haskell"].includes(lowerLang)) {
        tokens.push({ kind: "operator", text: "--" });
        MASTER_RE.lastIndex = match.index + 2;
      } else {
        tokens.push({ kind: "comment", text: full });
      }
    } else if (str) {
      tokens.push({ kind: "string", text: full });
    } else if (decorator) {
      tokens.push({ kind: "decorator", text: full });
    } else if (num) {
      tokens.push({ kind: "number", text: full });
    } else if (fnCall) {
      if (KEYWORDS.has(fnCall)) {
        tokens.push({ kind: "keyword", text: full });
      } else if (BUILTIN_TYPES.has(fnCall)) {
        tokens.push({ kind: "type", text: full });
      } else {
        tokens.push({ kind: "func", text: full });
      }
    } else if (ident) {
      if (KEYWORDS.has(ident)) {
        tokens.push({ kind: "keyword", text: full });
      } else if (LITERAL_NUMBERS.has(ident)) {
        tokens.push({ kind: "number", text: full });
      } else if (BUILTIN_TYPES.has(ident) || /^[A-Z][A-Za-z0-9_]+$/.test(ident)) {
        tokens.push({ kind: "type", text: full });
      } else {
        tokens.push({ kind: "plain", text: full });
      }
    } else if (op) {
      tokens.push({ kind: "operator", text: full });
    } else {
      tokens.push({ kind: "plain", text: full });
    }

    lastIndex = MASTER_RE.lastIndex;
  }

  if (lastIndex < line.length) {
    tokens.push({ kind: "plain", text: line.slice(lastIndex) });
  }
  return tokens;
}

export function detectCodeLanguage(code: string, hint?: string): string {
  const cleanHint = (hint || "").trim().toLowerCase();
  if (cleanHint && cleanHint !== "code" && cleanHint !== "text") return cleanHint;
  if (/^\s*(?:diff --git|@@\s*-\d+)/m.test(code)) return "diff";
  if (/^\s*(?:def |class |import |from .+ import )/m.test(code)) return "python";
  if (/^\s*(?:export |import .+ from |interface |type |const |let |function )/m.test(code)) {
    return code.includes(": ") ? "typescript" : "javascript";
  }
  if (/^\s*(?:SELECT|INSERT|UPDATE|DELETE|CREATE TABLE)\b/im.test(code)) return "sql";
  if (/^\s*\{[\s\S]*"[^"]+"\s*:/m.test(code)) return "json";
  if (/^\s*<[a-zA-Z][\w-]*[\s>]/.test(code)) return "html";
  return cleanHint || "code";
}

export function looksLikePlainCode(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed || trimmed.includes("```")) return false;
  const lines = trimmed.split(/\r?\n/);
  if (lines.length < 3) return false;
  const codeSignals = [
    /^\s*(?:def |async def |class |import |from \w+ import )/,
    /^\s*(?:function |const |let |var |export |interface |type |return\b)/,
    /^\s*(?:public |private |protected |static |package |func |fn |struct )/,
    /^\s*(?:if |elif |else:|for |while |try:|except\b|switch\b)/,
    /[{};]\s*$/,
    /^\s{2,}\S+/,
  ];
  let matchedLines = 0;
  for (const line of lines) {
    if (codeSignals.some((re) => re.test(line))) {
      matchedLines += 1;
    }
  }
  return matchedLines >= 2 && matchedLines / lines.length >= 0.4;
}

interface SyntaxHighlightedCodeProps {
  code: string;
  language?: string;
  showLineNumbers?: boolean;
  highlightedLine?: number | null;
  className?: string;
}

export function SyntaxHighlightedCode({
  code,
  language = "",
  showLineNumbers = false,
  highlightedLine = null,
  className = "",
}: SyntaxHighlightedCodeProps) {
  const effectiveLang = useMemo(() => detectCodeLanguage(code, language), [code, language]);
  const isDiff = effectiveLang === "diff" || effectiveLang === "patch";
  const lines = useMemo(() => code.split("\n"), [code]);

  return (
    <div className={`font-mono text-xs leading-6 ${className}`}>
      {lines.map((line, idx) => {
        const lineNum = idx + 1;
        const isHl = highlightedLine === lineNum;
        let diffBg = "";
        let diffText = "";
        if (isDiff) {
          if (line.startsWith("+") && !line.startsWith("+++")) {
            diffBg = "bg-emerald-500/12";
            diffText = "text-emerald-700 dark:text-emerald-300";
          } else if (line.startsWith("-") && !line.startsWith("---")) {
            diffBg = "bg-rose-500/12";
            diffText = "text-rose-700 dark:text-rose-300";
          } else if (line.startsWith("@@")) {
            diffBg = "bg-sky-500/10";
            diffText = "text-sky-600 dark:text-sky-400";
          }
        }

        const tokens = isDiff && diffText ? null : tokenizeLine(line, effectiveLang);

        return (
          <div
            key={lineNum}
            className={`flex min-w-max ${
              isHl ? "bg-violet-500/15" : diffBg
            }`}
          >
            {showLineNumbers && (
              <span
                aria-hidden="true"
                className={`mr-4 inline-block w-7 shrink-0 select-none text-right text-[11px] ${
                  isHl ? "font-bold text-violet-500" : "text-[var(--text-muted)]"
                }`}
              >
                {lineNum}
              </span>
            )}
            <span className={`whitespace-pre ${diffText || "text-[var(--text-primary)]"}`}>
              {tokens === null
                ? line || " "
                : tokens.length === 0
                  ? " "
                  : tokens.map((tok, tIdx) =>
                      tok.kind === "plain" ? (
                        <React.Fragment key={tIdx}>{tok.text}</React.Fragment>
                      ) : (
                        <span key={tIdx} className={TOKEN_CLASS[tok.kind]}>
                          {tok.text}
                        </span>
                      ),
                    )}
            </span>
          </div>
        );
      })}
    </div>
  );
}

interface MarkdownCodeBlockProps {
  code: string;
  language?: string;
  showLineNumbers?: boolean;
  maxHeightClass?: string;
}

export function MarkdownCodeBlock({
  code,
  language = "",
  showLineNumbers = true,
  maxHeightClass = "max-h-[420px]",
}: MarkdownCodeBlockProps) {
  const [copied, setCopied] = useState(false);
  const cleanCode = code.replace(/\n$/, "");
  const effectiveLang = useMemo(
    () => detectCodeLanguage(cleanCode, language),
    [cleanCode, language],
  );
  const lineCount = cleanCode ? cleanCode.split("\n").length : 0;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(cleanCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // clipboard blocked
    }
  };

  return (
    <div className="my-2.5 overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--code-bg)]">
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--code-header)] px-3 py-1.5 text-[11px]">
        <div className="flex items-center gap-2">
          <span className="font-mono font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
            {effectiveLang}
          </span>
          <span className="text-[10px] text-[var(--text-muted)]">
            {lineCount} {lineCount === 1 ? "line" : "lines"}
          </span>
        </div>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-emerald-500" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <div className={`overflow-auto p-3.5 ${maxHeightClass}`}>
        <SyntaxHighlightedCode
          code={cleanCode}
          language={effectiveLang}
          showLineNumbers={showLineNumbers && lineCount > 1}
        />
      </div>
    </div>
  );
}

export const markdownCodeComponents: Components = {
  pre({ children }) {
    return <>{children}</>;
  },
  code({ className, children, ...props }) {
    const match = /language-([a-zA-Z0-9_+-]+)/.exec(className || "");
    const rawText = String(children ?? "");
    const isBlock = Boolean(match) || rawText.includes("\n");
    if (!isBlock) {
      return (
        <code className={className} {...props}>
          {children}
        </code>
      );
    }
    return <MarkdownCodeBlock code={rawText} language={match?.[1] || ""} />;
  },
};
