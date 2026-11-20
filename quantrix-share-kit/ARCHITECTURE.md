# Quantrix Architecture, Tools & Roadmap

## 1. System Architecture

```text
+---------------------------------------------------------------+
|  Quantrix.exe (Electron: quantrix-desktop/main.mjs)           |
|  1. Checks http://127.0.0.1:11434/api/tags                    |
|     -> If offline, spawns `ollama serve` hidden               |
|  2. Picks free port on 127.0.0.1                              |
|  3. Spawns resources/scripts/local-ai-chat.mjs                |
|     (using ELECTRON_RUN_AS_NODE=1, no global Node needed)     |
|  4. Polls GET /api/health -> loads BrowserWindow              |
|  5. File -> Switch Workspace... calls POST /api/workspace     |
+-------------------------------+-------------------------------+
                                |
                                v HTTP (127.0.0.1:<port>)
+---------------------------------------------------------------+
|  Quantrix Backend & UI (scripts/local-ai-chat.mjs)            |
|  - Serves single-file Web UI at GET /                         |
|  - Exposes /api/health, /api/workspace, /api/tasks            |
|  - Persists sessions via scripts/local-chat-store.mjs         |
|  - Enforces tool policy via scripts/agent-permissions.mjs     |
|  - Runs 20-turn agent loop via scripts/agent-runtime.mjs      |
|  - Streams NDJSON activity, approval prompts & responses      |
+-------------------------------+-------------------------------+
                                |
                                v HTTP (127.0.0.1:11434)
+---------------------------------------------------------------+
|  Ollama Local LLM Runtime                                     |
|  - Executes local model inference (num_ctx: 16384 default)    |
+---------------------------------------------------------------+
```

---

## 2. Agent Tools & Default Permission Policy

Defined in `scripts/agent-permissions.mjs` (`DEFAULT_AGENT_TOOL_POLICY`):

| Tool | Default Mode | Purpose |
|---|---|---|
| `list_workspace_files` | `allow` | List readable files in the workspace |
| `read_workspace_file` | `allow` | Read a file (supports optional 1-indexed `startLine` & `endLine` with line numbers) |
| `search_workspace_files` | `allow` | Search literal text across workspace files |
| `list_background_tasks` | `allow` | List background tasks started via `run_command(isDaemon: true)` |
| `create_directory` | `ask` | Create a directory inside the workspace |
| `write_workspace_file` | `ask` | Create or overwrite a workspace file |
| `edit_workspace_file` | `ask` | Surgically replace a unique `target` substring with `replacement` |
| `run_project_check` | `ask` | Run approved npm scripts (`build`, `lint`, `test:e2e`) |
| `run_command` | `ask` | Run PowerShell (`powershell.exe -NoProfile -Command ...`) in workspace; supports `isDaemon: true` |
| `kill_background_task` | `ask` | Terminate a running background task by `taskId` |
| `delete_workspace_file` | `ask` | Delete a file inside the workspace |

---

## 3. Agent Loop & Continuity

- **20-Turn Modular Agent Loop (`scripts/agent-runtime.mjs`)**: `runAgent` executes up to 20 tool-calling turns per request, stops early if the exact same `{ name, args }` tool call fails twice in a row, and includes a refusal-recovery guard + BlueStacks/tool fallback for small local models.
- **In-Workspace Path Normalization**: Absolute paths inside the active workspace are normalized to relative paths automatically, while traversal (`..`), excluded directories, symlinks, and sensitive files (`.env`, secrets) are blocked.
- **Session Persistence**: `local-chat-store.mjs` writes each conversation atomically to `~/.quantrix/sessions` so interrupted turns can be recovered.
- **Handoff Continuity**: If `AI Management/handoff.md` exists in the workspace, Quantrix automatically loads it alongside `AI Management/backlog.md` into prompt context—allowing you to type `continue` to resume work seamlessly.

---

## 4. Implementation Status

### Completed
- **Core Local Chat & Persistence**: Single-file UI, Ollama streaming, atomic session store, concurrent chats, file/folder/image attachments, CPU/GPU/RAM telemetry, opt-in parallel read-only planning workers.
- **Phase 1 & Modular Runtime Upgrades**: Extracted `scripts/agent-runtime.mjs`, added `run_command` (PowerShell + `isDaemon` background tasks), `list_background_tasks`, `kill_background_task`, `read_workspace_file` line ranges, `edit_workspace_file`, `GET /api/tasks`, `POST /api/tasks/:id/kill`, `OLLAMA_NUM_CTX` (`16384` default), 20-turn loop with repeat-failure & refusal-recovery guards, `AI Management/handoff.md` continuity, and 20 passing unit tests inside `quantrix-share-kit` (22 in the main repo).
- **Standalone Windows Desktop App (`quantrix-desktop`)**: Unpacked `Quantrix.exe` with hidden `ollama serve` auto-start, free-port backend, persistent `Switch Workspace...` menu (`userData/config.json`), clean shutdown, and Desktop shortcut.
