# Ollama Configuration Details for Quantrix

This document covers the exact Ollama server, model, and Modelfile configuration used by Quantrix.

---

## 1. Ollama Server Settings (Windows)

Quantrix connects to Ollama over local HTTP at `http://127.0.0.1:11434` (configurable via `OLLAMA_URL`).

| Ollama Env Variable | Purpose | Typical Value |
|---|---|---|
| `OLLAMA_HOST` | Bind address & port for `ollama serve` | `127.0.0.1:11434` |
| `OLLAMA_MODELS` | Custom folder for downloaded GGUF models | `%USERPROFILE%\.ollama\models` |
| `OLLAMA_KEEP_ALIVE` | How long a model stays loaded in RAM/VRAM | `5m` (or `30m` for active coding) |
| `OLLAMA_NUM_PARALLEL` | Concurrent request slots (keep `1`–`2` on 4GB VRAM) | `1` or `2` |

### Auto-Start Behavior
- **`Quantrix.exe`**: On launch, checks `GET http://127.0.0.1:11434/api/tags` (1.5s timeout). If Ollama is offline, it spawns `ollama serve` hidden in the background.
- **`Start-Quantrix.bat`**: Checks `http://127.0.0.1:11434/api/tags` and starts `ollama serve` in the background if needed.

---

## 2. Quantrix ↔ Ollama Runtime Parameters

Quantrix sends requests to `POST ${OLLAMA_URL}/api/chat` with:
- **`model`**: Selected in the UI dropdown (defaults to `OLLAMA_MODEL` env var, fallback `qwen2.5-coder-4gb:latest`).
- **`options.num_ctx`**: Controlled by `OLLAMA_NUM_CTX` (default `16384` in Quantrix).
- **`options.temperature`**: Controlled by UI **Prompt settings** (default `0.2`).
- **`tools`**: Passes Quantrix's 11-tool schema (`AGENT_TOOLS`) when **Agent On** is enabled.

---

## 3. Observed `qwen2.5-coder-4gb:latest` Spec & Modelfile

The default lightweight model on this setup (`qwen2.5-coder-4gb:latest`) has the following configuration:

- **Architecture:** `qwen2` (3.4B parameters, `Q4_K_M` quantization)
- **Max Context Length:** `32768` (model default `num_ctx: 4096`, overridden at runtime by Quantrix's `OLLAMA_NUM_CTX=16384`)
- **Capabilities:** `tools`, `completion`
- **Parameters:** `temperature 0.2`
- **System Prompt:** `You are a crisp, accurate senior software engineer assistant. Keep answers concise and verified.`

To recreate a similar custom model on another machine, save a `Modelfile` and run `ollama create`:

```dockerfile
FROM qwen2.5-coder:3b
PARAMETER temperature 0.2
PARAMETER num_ctx 16384
SYSTEM "You are a crisp, accurate senior software engineer assistant. Keep answers concise and verified."
```

```powershell
ollama create qwen2.5-coder-4gb -f Modelfile
```

---

## 4. Recommended Models by Hardware

- **4 GB VRAM / 8–16 GB RAM:** `qwen2.5-coder-4gb:latest` (or `qwen2.5-coder:3b`) — fast, supports native tool calling (`tools`).
- **6–8+ GB VRAM / 16+ GB RAM:** `qwen2.5-coder:7b` (`ollama pull qwen2.5-coder:7b`) — stronger multi-step reasoning and fewer refusals.
- **Image / Screenshot Analysis:** Requires a vision-capable Ollama model (e.g., `qwen2.5vl` or `llama3.2-vision`).
