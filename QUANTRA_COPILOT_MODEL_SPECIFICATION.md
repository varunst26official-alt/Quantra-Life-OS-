# Quantra Copilot Model Specification

## 1. Current Deployed Hybrid NLU (`v1.0.0`)
- **Pipeline:** Input -> Confirmation/Cancellation exact match -> OOD/Safety Guardrail -> Deterministic Slot/Entity Extractors (`parseSystemActionIntent`, finance spend/income regexes) -> Multi-turn `ConversationService` context -> Trained `LocalNluModel.ts` (`quantra-copilot-nlu.json`, 519.0 KB, `T=1.45`, abstain `< 0.58`) -> Zod `CapabilityRegistry` -> `ConfirmationManager` -> `CapabilityExecutor` -> Grounded response formatter.
- **Safety Invariant:** The NLU model never executes code, SQL, or store mutations directly; every write requires Zod validation, confirmation (if consequential), and idempotency checking.

## 2. Candidate Local SLM Evaluation Matrix (Future Upgrade)

| Candidate | Est. Size (INT4) | Context | Peak RAM | License | Fit for 4GB Android |
|---|---|---|---|---|---|
| **TF-IDF + Regex Hybrid (Current)** | **0.5 MB** | Turn + state | **< 5 MB** | First-Party | **Optimal (0.024 ms)** |
| `all-MiniLM-L6-v2` (INT8 ONNX) | ~23 MB | 256 tokens | ~90 MB | Apache-2.0 | Good semantic upgrade |
| `SmolLM2-360M-Instruct` (INT4) | ~230 MB | 2,048 | ~450 MB | Apache-2.0 | Borderline on 4GB RAM |
| `Qwen2.5-0.5B-Instruct` (INT4) | ~380 MB | 32,768 | ~650 MB | Apache-2.0 | High RAM/thermal cost |

**Recommendation:** Keep the `0.5 MB` hybrid NLU for production mobile responsiveness; evaluate `all-MiniLM-L6-v2` (23 MB) next for zero-shot paraphrase matching before considering a 360M–500M SLM.
