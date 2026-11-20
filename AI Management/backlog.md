# AI Management: Work Log and Backlog

This file tracks project work carried out with Quantrix and tasks explicitly deferred to the backlog.

## In progress

- None.

## Backlog

- None.

## Work log

### 2026-11-20 — Modular runtime, PowerShell & background tasks, surgical edits, refusal recovery, and Quantrix Desktop app

- **Status:** Done
- Extracted the agent loop, path guards, file tools, and PowerShell/background task runner into `scripts/agent-runtime.mjs`, keeping `scripts/local-ai-chat.mjs` cleanly modular.
- Added `run_command` (PowerShell, foreground + `isDaemon` background tasks), `list_background_tasks`, `kill_background_task`, 1-indexed `read_workspace_file` line ranges, `edit_workspace_file`, `GET /api/health`, `GET/POST /api/workspace`, `GET /api/tasks`, `POST /api/tasks/:id/kill`, `OLLAMA_NUM_CTX` (default `16384`), 20-turn agent loop, repeat-failure guard, refusal-recovery guard, and `AI Management/handoff.md` continuity.
- Built standalone Windows desktop app `quantrix-desktop/dist/win-unpacked/Quantrix.exe` (with Desktop shortcut `C:\Users\Admin\Desktop\Quantrix.lnk`) featuring hidden `ollama serve` auto-start, free-port backend, persistent `Switch Workspace...` menu, and clean process cleanup.
- **Verification:** `node --check` on `scripts/agent-runtime.mjs`, `scripts/local-ai-chat.mjs`, and `quantrix-desktop/main.mjs` passed; `node --test scripts/*.test.mjs` passed (22/22 tests).

### 2026-11-20 — Build Quantrix agent and refresh chat interface

- **Status:** Done
- Added bounded project file tools, approved project checks, and deletion confirmation.
- Redesigned the chat UI with a plum gradient, floating controls, and a responsive composer.
- **Verification:** JavaScript syntax and Oxlint passed; agent file create/read and approval-gated delete passed; agent lint check passed; mobile layout has no horizontal overflow.

### 2026-11-20 — Create a persistent AI management backlog

- **Status:** Done
- Added this file and instructed Quantrix to read and update it for future project tasks.
- No specific fitness workout routine has been provided yet; workout details should only be recorded when supplied by the user.

### 2026-11-20 — Add visible agent activity

- **Status:** Done
- Agent tool calls now stream running/completed/failed status into each assistant message and are retained with local conversation history.
- The chat renders the activity as a compact, expandable timeline; project-check failures are shown as failures rather than successes.
- **Verification:** `node --check`, targeted Oxlint, repository lint, and a browser render check passed. Repository lint reported existing warnings outside this script.

### 2026-11-20 — Research local-first agent architecture

- **Status:** Research complete; implementation is backlog
- Reviewed architecture and UX patterns from [OpenHands](https://github.com/OpenHands/OpenHands), [Open WebUI](https://github.com/open-webui/open-webui), and [LibreChat](https://github.com/LibreChat-AI/LibreChat); the selected direction remains single-user and local-first.
- Prioritize recoverable local sessions, explicit tool permissions, and workspace isolation before adding remote integrations or multi-user features.

### 2026-11-20 — Add parallel planning and resource monitoring

- **Status:** Done
- Added an opt-in parallel mode with two concurrent, read-only local workers; one coordinator receives their reports and remains the only agent with project tools.
- Added a compact CPU, GPU, and RAM usage meter. NVIDIA GPU utilization and VRAM are shown when `nvidia-smi` is available; unsupported GPU telemetry is labeled unavailable.
- **Verification:** Local mock-model API check confirmed both worker reports reach the coordinator; system metrics returned valid CPU/RAM/GPU values; browser check confirmed the bar and parallel toggle fit a 390px viewport; syntax, targeted lint, and repository lint passed.

### 2026-11-20 — Ground project analysis and status answers

- **Status:** Done
- The screenshot showed a generic model refusal. The chat forwarded it because the model returned no tool call; with no folder selected, project-overview questions also had no repository files attached. Parallel workers cannot inspect files by design, so they were unnecessary for a Markdown status question.
- Added bounded automatic README/package context for project-overview prompts and the actual backlog contents for Markdown/backlog status questions. Status questions now bypass parallel fan-out, and the system prompt tells the coordinator to answer safe project requests from evidence.
- Markdown status questions read the persistent log directly and return a verified answer rather than relying on a language-model guess.
- **Verification:** Mock-model API checks confirmed overview context and backlog evidence are included and status questions do not start parallel workers. Syntax, targeted Oxlint, and repository lint passed.

### 2026-11-20 — Persist sessions, gate agent tools, and support concurrent chats and attachments

- **Status:** Done
- Added atomic local conversation persistence with interrupted-turn recovery, plus per-tool `allow` / `ask` / `deny` controls. Mutating tools ask for approval by default.
- Made activity, cancellation, and busy state conversation-specific so one chat can continue while another is running.
- Added file selection, clipboard images, and file/folder drag-and-drop. Text attachments are bounded; images are compressed and require a vision-capable local model for analysis.
- **Verification:** Store and permission tests passed (11 total); syntax and targeted Oxlint passed. Browser checks confirmed chat concurrency, pasted image and text attachment behavior, and file/folder drop traversal. Image data is intentionally not persisted with chat history.
