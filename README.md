# Shuddho

**Your words, refined.** · 100% local AI writing for Windows.

Shuddho is a premium local writing assistant. Select text in any app, press **Alt+Shift+S**, and refine it with a local model through [Ollama](https://ollama.com). Your writing never leaves your computer.

## Features (MVP)

- Floating compact editor (Replace / Copy / Retry)
- Configurable global shortcut (default `Alt+Shift+S`)
- System-wide selection capture (clipboard-safe Ctrl+C fallback)
- Rewrite modes: Rephrase, Grammar, Professional, Casual, Clear, Concise, Expand, Improve, Custom
- Tone control
- Refine hints: More natural / concise / professional / Keep my wording
- Ollama model detection & selection
- System tray, light/dark/system theme
- No accounts, cloud APIs, telemetry, or uploads

## Requirements

1. **Windows 10/11**
2. **Node.js 20+**
3. **[Ollama](https://ollama.com/download)** running locally
4. A capable local model, for example:

```bash
ollama pull qwen2.5:14b
# or
ollama pull llama3.1:8b
# or
ollama pull mistral-small
```

## Develop

```bash
npm install
npm run dev
```

## Build

```bash
npm run build
npm run dist
```

## How to use

1. Start Ollama and ensure a model is installed
2. Launch Shuddho (`npm run dev` or the installed app)
3. Open Settings and select your model
4. Select text in Chrome, Word, Slack, VS Code, etc.
5. Press **Alt+Shift+S** (or your custom shortcut from Settings)
6. Review the rewrite → **Enter** to Replace, **Esc** to close, **Ctrl+C** to Copy

## Privacy

> **Your writing never leaves your computer.**

All inference runs against your local Ollama endpoint (`http://127.0.0.1:11434` by default). History is off by default.

## Architecture

- **Electron** desktop shell (tray, hotkeys, floating window)
- **React** floating UI + settings
- **Ollama** HTTP API (`/api/tags`, `/api/show`, `/api/generate`)
- Dedicated prompt system for meaning preservation, tone, modes, and minimal editing
- Output cleaner strips AI preambles

The AI provider interface is isolated in `electron/shared/ollama.ts` so it can be replaced later without rewriting the product UI.
