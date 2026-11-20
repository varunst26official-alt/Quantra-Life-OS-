# Quantrix + Local Ollama Setup Guide

Quantrix is a local-first AI coding & workspace assistant powered by **Ollama**. It runs 100% on your machine with zero cloud API keys, supports tool calling (reading/editing files, running PowerShell commands, managing background tasks), persists conversations locally, and can be launched either as a standalone Windows desktop app (`Quantrix.exe`) or directly with Node.js.

---

## 1. Prerequisites

1. **Windows 10 / 11** (64-bit)
2. **Ollama**: Download and install from [https://ollama.com](https://ollama.com).
   - Pull a tool-capable local coding model (default used by Quantrix is `qwen2.5-coder-4gb:latest`, or use any tool-capable Ollama model such as `qwen2.5-coder:7b`):
     ```powershell
     ollama pull qwen2.5-coder:7b
     ```
   - See **[OLLAMA_CONFIG.md](OLLAMA_CONFIG.md)** for full Ollama server settings, `Modelfile` details, and hardware recommendations.
3. **Node.js 20+** (required only if running from `scripts/` or building `Quantrix.exe` from source; the packaged `Quantrix.exe` runs standalone without a global Node install).

---

## 2. Quick Start

### Option A: Run Directly from This Shareable Folder
1. Double-click **`Start-Quantrix.bat`** (or run in PowerShell):
   ```powershell
   node scripts/local-ai-chat.mjs
   ```
2. If Ollama is not already running, `Start-Quantrix.bat` starts `ollama serve` in the background.
3. Open your browser to `http://127.0.0.1:3100` (the bat file opens it automatically).

> **Tip:** To point Quantrix at a specific project folder, set `LOCAL_CHAT_WORKSPACE`:
> ```powershell
> $env:LOCAL_CHAT_WORKSPACE = "C:\path\to\your\project"
> node scripts/local-ai-chat.mjs
> ```

### Option B: Standalone Windows Desktop App (`Quantrix.exe`)
If you have the built `quantrix-desktop\dist\win-unpacked\` folder:
1. Run `Quantrix.exe` (or use the Desktop shortcut `Quantrix.lnk`).
2. `Quantrix.exe` automatically:
   - Checks `http://127.0.0.1:11434/api/tags` and starts `ollama serve` hidden if Ollama is not running.
   - Picks a free local port on `127.0.0.1` and launches the bundled `local-ai-chat.mjs` backend.
   - Opens the native Quantrix window with **File → Switch Workspace...** (`Ctrl+O`), **Reload** (`Ctrl+R`), and **Quit** (`Ctrl+Q`).

---

## 3. Building `Quantrix.exe` from Source

Inside `quantrix-desktop/`:
```powershell
npm install
npm start       # Launch in Electron dev mode
npm run build   # Package into dist\win-unpacked\Quantrix.exe
```

`electron-builder` bundles `main.mjs`, `build/icon.png`, and copies `local-ai-chat.mjs`, `agent-runtime.mjs`, `agent-permissions.mjs`, and `local-chat-store.mjs` into `resources/scripts/`.

---

## 4. Environment Variables

| Variable | Default | Description |
|---|---|---|
| `LOCAL_CHAT_PORT` | `3100` | HTTP port (`0` picks an ephemeral free port) |
| `LOCAL_CHAT_WORKSPACE` | `process.cwd()` | Root project directory for agent file & command tools |
| `OLLAMA_URL` | `http://127.0.0.1:11434` | Local Ollama API base URL |
| `OLLAMA_MODEL` | `qwen2.5-coder-4gb:latest` | Default model pre-selected in the UI |
| `OLLAMA_NUM_CTX` | `16384` | Context window size passed to Ollama |
| `LOCAL_CHAT_DATA_DIR` | `%USERPROFILE%\.quantrix\sessions` | Directory where chat sessions are atomically persisted |

---

## 5. Verification & Tests

Run the included unit tests (20 tests covering permissions, modular runtime, path guards, approval decline/timeout, cancellation, background tasks, refusal recovery, workspace file line ranges, surgical edits, `run_command` gating, session store, and `handoff.md` continuity):

```powershell
node --check scripts/agent-runtime.mjs
node --check scripts/local-ai-chat.mjs
node --test scripts/*.test.mjs
```

---

## 6. Troubleshooting

- **UI shows "Ollama offline"**: Make sure Ollama is installed and `ollama serve` is running on `127.0.0.1:11434`. Verify with `curl http://127.0.0.1:11434/api/tags`.
- **Model does not call tools**: Select a model that supports Ollama native tool calling (e.g., `qwen2.5-coder:7b`, `qwen2.5-coder-4gb:latest`, `llama3.1`).
- **Command or file edit blocked**: Check **Settings** in the Quantrix UI to adjust per-tool permissions (`allow`, `ask`, or `deny`).
