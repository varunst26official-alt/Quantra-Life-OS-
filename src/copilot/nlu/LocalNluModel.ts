/**
 * Quantra On-Device Copilot NLU Intent Classifier
 * Loads `/models/quantra-copilot-nlu.json` 100% offline with temperature-scaled
 * confidence and abstention support.
 */

export interface CopilotNluModelJson {
  version: string;
  modelType: string;
  temperature?: number;
  abstainThreshold?: number;
  labels: string[];
  vocab: string[];
  idf: number[];
  weights: number[][];
  bias: number[];
  metrics?: Record<string, any>;
}

export interface NluPrediction {
  intent: string;
  confidence: number; // 0 - 1
  abstained: boolean;
  usedModel: boolean;
}

let nluModel: CopilotNluModelJson | null = null;
let nluVocabIndex: Map<string, number> | null = null;
let nluLoadPromise: Promise<boolean> | null = null;

export function loadLocalNluModelFromJson(model: CopilotNluModelJson): void {
  nluModel = model;
  const map = new Map<string, number>();
  for (let i = 0; i < model.vocab.length; i++) {
    map.set(model.vocab[i], i);
  }
  nluVocabIndex = map;
}

export function isLocalNluModelLoaded(): boolean {
  return nluModel !== null && nluVocabIndex !== null;
}

export async function initLocalNluModel(
  modelUrl = '/models/quantra-copilot-nlu.json'
): Promise<boolean> {
  if (isLocalNluModelLoaded()) return true;
  if (nluLoadPromise) return nluLoadPromise;

  nluLoadPromise = (async () => {
    try {
      if (typeof fetch !== 'function') return false;
      const res = await fetch(modelUrl, { cache: 'force-cache' });
      if (!res.ok) return false;
      const data = (await res.json()) as CopilotNluModelJson;
      if (!data || !Array.isArray(data.vocab) || !Array.isArray(data.weights)) return false;
      loadLocalNluModelFromJson(data);
      return true;
    } catch {
      return false;
    } finally {
      nluLoadPromise = null;
    }
  })();

  return nluLoadPromise;
}

if (typeof window !== 'undefined' && typeof fetch === 'function') {
  void initLocalNluModel();
}

function normalizeNluText(text: string): string {
  return text
    .toLowerCase()
    .replace(/\b\d+(?:\.\d+)?\b/g, ' NUM ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractNluFeatures(text: string): string[] {
  const norm = normalizeNluText(text);
  if (!norm) return [];
  const words = norm.split(' ');
  const feats: string[] = [];

  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (w.length >= 2) feats.push(`w:${w}`);
    if (i < words.length - 1) feats.push(`w2:${w}_${words[i + 1]}`);
    if (w.length >= 2 && w !== 'num') {
      const padded = `<${w}>`;
      const L = padded.length;
      for (const n of [3, 4, 5]) {
        if (L >= n) {
          for (let j = 0; j <= L - n; j++) {
            feats.push(`c:${padded.slice(j, j + n)}`);
          }
        }
      }
    }
  }
  return feats;
}

export function predictNluIntentSync(text: string): NluPrediction {
  if (!nluModel || !nluVocabIndex) {
    return { intent: 'OUT_OF_SCOPE', confidence: 0, abstained: true, usedModel: false };
  }

  const feats = extractNluFeatures(text);
  if (feats.length === 0) {
    return { intent: 'OUT_OF_SCOPE', confidence: 0, abstained: true, usedModel: true };
  }

  const counts = new Map<number, number>();
  for (const f of feats) {
    const idx = nluVocabIndex.get(f);
    if (idx !== undefined) {
      counts.set(idx, (counts.get(idx) ?? 0) + 1);
    }
  }
  if (counts.size === 0) {
    return { intent: 'OUT_OF_SCOPE', confidence: 0, abstained: true, usedModel: true };
  }

  const { idf, weights, bias, labels, temperature = 1.0 } = nluModel;
  const abstainThreshold = Math.max(nluModel.abstainThreshold ?? 0.58, 0.58);
  const indices: number[] = [];
  const values: number[] = [];
  let normSq = 0;

  counts.forEach((cnt, idx) => {
    const v = (1.0 + Math.log(cnt)) * idf[idx];
    indices.push(idx);
    values.push(v);
    normSq += v * v;
  });

  const norm = Math.sqrt(normSq);
  if (norm === 0) {
    return { intent: 'OUT_OF_SCOPE', confidence: 0, abstained: true, usedModel: true };
  }
  for (let i = 0; i < values.length; i++) values[i] /= norm;

  const numClasses = labels.length;
  const logits = new Array<number>(numClasses);
  let maxLogit = -Infinity;

  for (let c = 0; c < numClasses; c++) {
    let z = bias[c];
    const row = weights[c];
    for (let k = 0; k < indices.length; k++) {
      z += row[indices[k]] * values[k];
    }
    z /= temperature;
    logits[c] = z;
    if (z > maxLogit) maxLogit = z;
  }

  let sumExp = 0;
  let bestIdx = 0;
  let bestLogit = -Infinity;
  for (let c = 0; c < numClasses; c++) {
    sumExp += Math.exp(logits[c] - maxLogit);
    if (logits[c] > bestLogit) {
      bestLogit = logits[c];
      bestIdx = c;
    }
  }

  const prob = Math.exp(bestLogit - maxLogit) / sumExp;
  const intent = labels[bestIdx];
  const abstained = prob < abstainThreshold || intent === 'OUT_OF_SCOPE';

  return {
    intent: abstained ? 'OUT_OF_SCOPE' : intent,
    confidence: Math.round(prob * 1000) / 1000,
    abstained,
    usedModel: true,
  };
}
