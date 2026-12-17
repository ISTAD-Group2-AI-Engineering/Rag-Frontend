# Studio Reviewer — Frontend (Next.js + TypeScript + Tailwind)

Clean, bilingual (**English & Khmer**), Dark/Light web workspace for **Studio Reviewer** — combining **Document RAG Chat**, **PDF & Slide Deck Management**, and an embedded **Code Reviewer Studio** with live SSE streaming, syntax-highlighted code editing, folder & GitHub import, inline Fixed Code with side-by-side Compare, and A4 PDF report export.

- **Live App (Vercel):** `https://studioreviewer.vercel.app/`
- **Backend Repo:** `https://github.com/ISTAD-Group2-AI-Engineering/Rag-Backend`

---

## Frontend Architecture

```mermaid
flowchart TB
    subgraph APP["Next.js App Router (src/app/page.tsx)"]
        SIDEBAR["Sidebar.tsx\n• New Chat · Code Reviewer Studio\n• Chat / Documents Switcher\n• Recent Chats (linked reviews)\n• Ollama Status & Settings"]
        CHAT["Chat Workspace\n• ChatView.tsx (Markdown + Citations)\n• CodeReviewMessage.tsx (Score + Fixes)\n• ChatInput.tsx (+ Attach · Mode ▾ · Docs · Model)"]
        DOCS["DocumentsView.tsx\n• Folder & Multi-PDF Upload\n• Document Text & Slide Viewer"]
        STUDIO["CodeReviewerWorkspace.tsx\n• Live Syntax-Colored Editor\n• Folder & GitHub Repo Importer\n• Issues + Inline Fixed Code\n• Side-by-Side Diff Compare\n• History & Codebase RAG Drawer\n• PDF Report Export"]
        SETTINGS["SettingsModal.tsx\n• Theme & Language (EN / ខ្មែរ)\n• RAG Top-K & Min-Score\n• Ollama Pull / Cancel / Delete"]
    end

    subgraph SHARED["Shared UI & Context"]
        CTX["AppSettingsContext.tsx\nTheme · Language · RAG Defaults"]
        SYNTAX["SyntaxCodeBlock.tsx\nLight/Dark Syntax Highlighter\n(Keywords · Strings · Diffs · Copy)"]
        I18N["lib/i18n.ts\nFull EN & Khmer Dictionary"]
    end

    subgraph API["API & Streaming Layer"]
        CHATAPI["lib/api.ts\n• SSE Chat Stream + 422 Fallback\n• Model Pull / Cancel / Delete\n• Documents & Conversations"]
        AGENTAPI["lib/codeReviewerApi.ts\n• SSE Code Review Stream\n• GitHub Fetch (+ Direct REST Fallback)\n• PDF Download (+ Printable A4 Fallback)"]
    end

    BE["FastAPI Backend (Docker / Render)\nhttps://rag-backend-tob1.onrender.com"]

    SIDEBAR --> CHAT
    SIDEBAR --> DOCS
    SIDEBAR --> STUDIO
    SIDEBAR --> SETTINGS

    CHAT --> SYNTAX
    STUDIO --> SYNTAX
    APP --> CTX
    APP --> I18N

    CHAT --> CHATAPI
    DOCS --> CHATAPI
    SETTINGS --> CHATAPI
    STUDIO --> AGENTAPI

    CHATAPI -->|"HTTPS + SSE"| BE
    AGENTAPI -->|"HTTPS + SSE"| BE
```

---

## Key Features

- **Minimal Claude-Style Chat Composer (`ChatInput.tsx`):**
  - Single **`+`** popover (`Attach PDF`, `Attach Code`, `Sample code`), compact **`Mode ▾`** dropdown (`Auto`, `Docs only`, `General`, `Code Review`), per-chat **Document Scope** selector, and inline **Model Selector**.
  - **Interruptible Streaming:** Click **Stop** (or type and send a new message) to immediately halt generation with zero stuck `Thinking...` indicators.
- **Full Light & Dark Syntax Highlighting (`SyntaxCodeBlock.tsx`):**
  - Highlights keywords, strings, functions, types, numbers, decorators, comments, and Git diff lines across sent chat code (including raw pasted code without backticks), AI responses, the Code Reviewer editor, Inline Fixed Code cards, and Diff Compare panes.
- **Embedded Code Reviewer Studio (`CodeReviewerWorkspace.tsx`):**
  - Paste code, upload individual files or entire folders (`webkitdirectory` + drag-and-drop), or import public **GitHub repositories**.
  - Live SSE agent step pills, quality **Score Ring**, clickable line jumps (`L8 →`), **Fixed Code displayed directly below Issues** (`Apply` / `Copy` / `Compare`), **History & Codebase RAG** drawer, and 1-click **PDF Report** download.
- **Documents & Slide Decks (`DocumentsView.tsx`):**
  - Upload single PDFs, batches, or folders, view extracted text or visual slide images, search inside files, and scope any chat to specific folders/PDFs.
- **Ollama Model Manager (`SettingsModal.tsx`):**
  - Pull new Ollama models in the background with live progress bars, **Cancel** active downloads, **Retry**, or **Delete** installed models.
- **Bilingual English & Khmer UI:** Full EN / `ខ្មែរ` switcher with `Plus Jakarta Sans` + `Noto Sans Khmer` typography and Dark/Light themes.

---

## Project Structure

```text
frontend/
├── src/
│   ├── app/
│   │   ├── globals.css              # Light/Dark CSS variables & syntax highlight token colors
│   │   ├── layout.tsx               # Fonts (EN/KM), metadata, icons & AppSettingsProvider
│   │   ├── page.tsx                 # Main layout integrating Chat, Documents, Code Reviewer & Settings
│   │   └── code-reviewer/page.tsx   # Standalone /code-reviewer route
│   ├── components/
│   │   ├── ChatInput.tsx            # Minimal composer (+ attach menu, Mode dropdown, Model selector)
│   │   ├── ChatView.tsx             # Streaming message list, citations & feedback actions
│   │   ├── CodeReviewMessage.tsx    # Structured score, findings & Fixed Code card inside Chat
│   │   ├── DocumentScopeSelector.tsx# Per-chat PDF/folder filter
│   │   ├── DocumentsView.tsx        # PDF/folder library & Slide/Text viewer
│   │   ├── ModelSelector.tsx        # Compact Ollama model switcher
│   │   ├── SettingsModal.tsx        # Appearance, RAG controls & Ollama pull/cancel/delete manager
│   │   ├── Sidebar.tsx              # Persistent navigation & recent chats
│   │   ├── SourceCitations.tsx      # Expandable RAG source passages
│   │   ├── SyntaxCodeBlock.tsx      # Zero-dependency Light/Dark syntax highlighter
│   │   └── code-reviewer/
│   │       └── CodeReviewerWorkspace.tsx  # Full Code Reviewer Studio UI
│   ├── context/
│   │   └── AppSettingsContext.tsx   # Persisted theme, language & RAG preferences
│   └── lib/
│       ├── api.ts                   # REST + SSE chat client, error formatter & model pull/cancel API
│       ├── codeReviewerApi.ts       # Code Reviewer SSE client + GitHub & PDF resilience fallbacks
│       ├── fileDrop.ts              # Recursive drag-and-drop folder/file reader
│       ├── i18n.ts                  # English & Khmer translations
│       └── types.ts                 # Shared TypeScript interfaces
└── package.json
```

---

## Quick Start

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Backend URL

Create `.env.local` in `frontend/`:

```env
NEXT_PUBLIC_API_URL=http://localhost:8000
```

*(For production on Vercel, set `NEXT_PUBLIC_API_URL=https://rag-backend-tob1.onrender.com` in Project Environment Variables.)*

### 3. Run Locally & Verify

```bash
npm run dev        # Starts Next.js at http://localhost:3000
npm run typecheck  # Runs tsc --noEmit
npm run build      # Production build
```
