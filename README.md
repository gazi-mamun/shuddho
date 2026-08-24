# Shuddho

**Your words, refined.** · 100% local AI writing for Windows.

Shuddho is a premium local writing assistant. Select text in any app, press your shortcut (default **Alt+Shift+S**), and refine it with a local model through [Ollama](https://ollama.com). Your writing never leaves your computer.

## Install

### 1. Install Ollama and a model

Shuddho does **not** include AI models. You need [Ollama](https://ollama.com) running on the same PC.

1. Download and install Ollama for Windows: [https://ollama.com/download](https://ollama.com/download)
2. Open **PowerShell** or **Command Prompt** and pull a model (pick one):

```bash
ollama pull qwen2.5:14b
```

```bash
ollama pull llama3.1:8b
```

```bash
ollama pull mistral-small
```

3. Confirm Ollama is running:

```bash
ollama list
```

You should see your model in the list. Leave Ollama running in the background (it usually starts with Windows).

### 2. Download Shuddho

1. Open **[Releases](https://github.com/gazi-mamun/shuddho/releases)** (on the repo home page: right sidebar → **Releases**, or the link above).
2. Open the newest release (for example `v0.1.1`).
3. Under **Assets**, download **`Shuddho-Setup-x.y.z.exe`**.

If **Releases** is empty or there is no `.exe` under Assets, an installer has not been published yet. Use a development build instead:

```bash
npm install
npm run package
```

Then run the file in `artifacts/Shuddho-Setup-x.y.z.exe`.

### 3. Run the installer (SmartScreen)

Windows may show **“Windows protected your PC”** because the installer is not code-signed yet. That is expected for early public builds.

1. Click **More info**
2. Click **Run anyway**
3. Follow the setup wizard (you can choose the install folder)
4. Finish — Shuddho appears in the Start Menu and on the Desktop

### 4. First launch

1. Start **Shuddho**
2. Open **Settings** (gear icon)
3. Select your Ollama **model**
4. Optionally change the **global shortcut**
5. Select text in any app → press the shortcut → review → **Replace**

## How to use

1. Make sure Ollama is running and a model is installed
2. Launch Shuddho
3. Select text in Chrome, Word, Slack, VS Code, WhatsApp Web, etc.
4. Press **Alt+Shift+S** (or your custom shortcut)
5. Review the rewrite → **Enter** / **Replace**, **Esc** to close, **Copy** to copy

## Features

- Floating editor with Replace / Copy / Retry
- Configurable global shortcut (default `Alt+Shift+S`)
- System-wide selection capture
- Tone control and refine-further chat
- Ollama model detection & selection
- System tray, light / dark / system theme
- No accounts, cloud APIs, telemetry, or uploads

## Privacy

> **Your writing never leaves your computer.**

All inference runs against your local Ollama endpoint (`http://127.0.0.1:11434` by default). History is off by default.

## Develop

Requirements: **Windows 10/11**, **Node.js 20+**, **Ollama**.

```bash
npm install
npm run dev
```

```bash
npm run typecheck
```

## Package (local installer)

Build a Windows NSIS installer on your machine:

```bash
npm run package
```

Output: `artifacts/Shuddho-Setup-<version>.exe`

(`npm run dist` is the same command.)

Unsigned builds skip Windows code-sign tooling so packaging works without admin/symlink privileges. If you still hit a `winCodeSign` / symbolic-link error, enable **Developer Mode** in Windows Settings, delete `%LOCALAPPDATA%\electron-builder\Cache\winCodeSign`, and run `npm run package` again.

## Releases & versioning

Only **`main`** is long-lived. Short feature branches merge into it. Versions are **git tags** (`v0.1.1`, …).

When a `feat:` / `fix:` (etc.) lands on `main`, CI:

1. Bumps the version from the conventional commit
2. Updates `CHANGELOG.md`
3. Builds `Shuddho-Setup-<version>.exe`
4. Publishes a **GitHub Release** with the installer

`docs:` / `chore:` / `ci:` commits do not publish a new installer.

See [CONTRIBUTING.md](CONTRIBUTING.md) for the full workflow.

## Architecture

- **Electron** desktop shell (tray, hotkeys, floating window)
- **React** floating UI + settings
- **Ollama** HTTP API (`/api/tags`, `/api/show`, `/api/generate`)
- Prompt system for meaning preservation, tone, and modes
- Output cleaner strips AI preambles

The AI provider is isolated in `electron/shared/ollama.ts` so it can be replaced later without rewriting the UI.

## License

MIT — see [LICENSE](LICENSE).
