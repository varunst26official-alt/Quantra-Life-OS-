/**
 * Quantra 100% On-Device Transaction & UPI Narration Classifier
 * Runs completely offline (zero API keys, zero external servers) using a
 * character+word n-gram TF-IDF + Logistic Regression model exported to
 * `/models/quantra-txn-classifier.json`, with a fast keyword fallback if
 * the model asset has not finished loading yet.
 */

import type { ExpenseCategory } from '@/types/finance';

export interface TxnClassifierModel {
  version: string;
  modelType: string;
  temperature?: number;
  abstainThreshold?: number;
  labels: string[];
  vocab: string[];
  idf: number[];
  weights: number[][];
  bias: number[];
  metrics?: {
    trainSize: number;
    valSize: number;
    valAccuracy: number;
    lockedTestAccuracy?: number;
    lockedTestMacroF1?: number;
    lockedUnseenAccuracy?: number;
    lockedUnseenMacroF1?: number;
    hfValAccuracy?: number;
    augValAccuracy?: number;
  };
}

export interface TxnClassificationResult {
  category: ExpenseCategory;
  rawLabel: string;
  confidence: number; // 0 - 100
  isSelfTransfer: boolean;
  isInvestment: boolean;
  isIncome: boolean;
  usedModel: boolean;
  abstained?: boolean;
}

const VALID_EXPENSE_CATEGORIES = new Set<ExpenseCategory>([
  'HOUSING_RENT',
  'EMI_LOANS',
  'FOOD_DINING',
  'UTILITIES_BILLS',
  'SHOPPING_LIFESTYLE',
  'TRAVEL_COMMUTE',
  'HEALTHCARE_INSURANCE',
  'ENTERTAINMENT_SUBS',
  'EDUCATION',
  'OTHER_EXPENSE',
]);

let loadedModel: TxnClassifierModel | null = null;
let vocabIndex: Map<string, number> | null = null;
let loadPromise: Promise<boolean> | null = null;

/**
 * Load model weights directly from a parsed JSON object (useful in tests / Node / preloaded bundles).
 */
export function loadLocalTxnModelFromJson(model: TxnClassifierModel): void {
  loadedModel = model;
  const map = new Map<string, number>();
  for (let i = 0; i < model.vocab.length; i++) {
    map.set(model.vocab[i], i);
  }
  vocabIndex = map;
}

export function isLocalTxnModelLoaded(): boolean {
  return loadedModel !== null && vocabIndex !== null;
}

/**
 * Preload `/models/quantra-txn-classifier.json` in browser/WebView environments.
 * Safe to call multiple times; deduplicates in-flight fetches.
 */
export async function initLocalTxnClassifier(
  modelUrl = '/models/quantra-txn-classifier.json'
): Promise<boolean> {
  if (isLocalTxnModelLoaded()) return true;
  if (loadPromise) return loadPromise;

  loadPromise = (async () => {
    try {
      if (typeof fetch !== 'function') return false;
      const res = await fetch(modelUrl, { cache: 'force-cache' });
      if (!res.ok) return false;
      const data = (await res.json()) as TxnClassifierModel;
      if (!data || !Array.isArray(data.vocab) || !Array.isArray(data.weights)) {
        return false;
      }
      loadLocalTxnModelFromJson(data);
      return true;
    } catch {
      return false;
    } finally {
      loadPromise = null;
    }
  })();

  return loadPromise;
}

// Kick off non-blocking background preload in browser environments
if (typeof window !== 'undefined' && typeof fetch === 'function') {
  void initLocalTxnClassifier();
}

function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/\b\d{6,}\b/g, ' NUM_LONG ')
    .replace(/\b\d{2,4}\b/g, ' NUM ')
    .replace(/[^a-z0-9@._\s/-]/g, ' ')
    .replace(/[/._-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractFeatures(text: string): string[] {
  const norm = normalizeText(text);
  if (!norm) return [];
  const words = norm.split(' ');
  const feats: string[] = [];

  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (w.length >= 2) {
      feats.push(`w:${w}`);
    }
    if (i < words.length - 1) {
      feats.push(`w2:${w}_${words[i + 1]}`);
    }
    if (w.length >= 2 && !w.startsWith('num')) {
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

function mapRawLabelToResult(
  rawLabel: string,
  confidence: number,
  usedModel: boolean,
  abstained = false
): TxnClassificationResult {
  const isSelfTransfer = rawLabel === 'SELF_TRANSFER';
  const isInvestment = rawLabel === 'INVESTMENT';
  const isIncome = rawLabel === 'INCOME_SALARY';

  const category: ExpenseCategory = VALID_EXPENSE_CATEGORIES.has(rawLabel as ExpenseCategory)
    ? (rawLabel as ExpenseCategory)
    : 'OTHER_EXPENSE';

  return {
    category,
    rawLabel,
    confidence: Math.max(1, Math.min(99, Math.round(confidence))),
    isSelfTransfer,
    isInvestment,
    isIncome,
    usedModel,
    abstained,
  };
}

/**
 * Fast deterministic fallback used only when the local JSON model hasn't loaded yet.
 */
function fallbackKeywordClassify(text: string): TxnClassificationResult {
  const lower = text.toLowerCase();

  if (/self\s*transfer|own\s*account|transfer\s*to\s*self|between\s*(?:my\s*)?own\s*accounts/i.test(lower)) {
    return mapRawLabelToResult('SELF_TRANSFER', 88, false);
  }
  if (/zerodha|groww|upstox|angel\s*one|kuvera|smallcase|mutual\s*fund|\bsip\b|\bppf\b|\bnps\b|clearing|iccl|bsemf|demat/i.test(lower)) {
    return mapRawLabelToResult('INVESTMENT', 88, false);
  }
  if (/salary\s*credit|payroll|stipend|dividend\s*credit|interest\s*credit|reimbursement|itr\s*refund|cashback/i.test(lower)) {
    return mapRawLabelToResult('INCOME_SALARY', 88, false);
  }
  if (/swiggy|zomato|briyani|biryani|tiffin|hotel|restaurant|cafe|coffee|tea|bakery|cakes|sweets|shawarma|dosa|idli|mcdonald|starbucks|domino|pizza|burger|mess|kitchen|kadai/i.test(lower)) {
    return mapRawLabelToResult('FOOD_DINING', 86, false);
  }
  if (/apollo|kauvery|hospital|pharmacy|medical|medicals|medplus|pharmeasy|1mg|netmeds|practo|clinic|doctor|lab|scans|dental|insurance|lic|star\s*health|hdfc\s*ergo|icici\s*prudential/i.test(lower)) {
    return mapRawLabelToResult('HEALTHCARE_INSURANCE', 86, false);
  }
  if (/tangedco|tneb|bescom|electricity|eb\s*bill|airtel|jio|vodafone|\bvi\b|bsnl|broadband|fibernet|tata\s*play|dth|water\s*bill|gas|indane|bharat\s*gas|recharge|bbps/i.test(lower)) {
    return mapRawLabelToResult('UTILITIES_BILLS', 86, false);
  }
  if (/zepto|blinkit|instamart|bigbasket|amazon|flipkart|myntra|ajio|nykaa|dmart|croma|reliance|silks|pothys|saravana\s*stores|provision|supermarket|mart|stores|shop|textiles|jewel|zudio|zara/i.test(lower)) {
    return mapRawLabelToResult('SHOPPING_LIFESTYLE', 86, false);
  }
  if (/uber|ola|rapido|redbus|abhibus|irctc|metro|petrol|fuel|diesel|iocl|bpcl|hpcl|shell|fastag|toll|parking|indigo|makemytrip|cleartrip|auto|travels/i.test(lower)) {
    return mapRawLabelToResult('TRAVEL_COMMUTE', 86, false);
  }
  if (/bookmyshow|mayajaal|pvr|inox|sathyam|cinema|theatre|movie|netflix|spotify|prime\s*video|hotstar|sonyliv|youtube\s*premium/i.test(lower)) {
    return mapRawLabelToResult('ENTERTAINMENT_SUBS', 86, false);
  }
  if (/emi|loan|bajaj\s*finserv|muthoot|manappuram|cars24|chits|credit\s*card\s*(?:bill|payment)/i.test(lower)) {
    return mapRawLabelToResult('EMI_LOANS', 85, false);
  }
  if (/rent|nobroker|housing\.com|maintenance|society|hostel|pg\b/i.test(lower)) {
    return mapRawLabelToResult('HOUSING_RENT', 85, false);
  }
  if (/school\s*fee|college\s*fee|tuition|university|udemy|coursera|byju|unacademy|vedantu|books|stationery/i.test(lower)) {
    return mapRawLabelToResult('EDUCATION', 85, false);
  }

  return mapRawLabelToResult('OTHER_EXPENSE', 60, false);
}

/**
 * Synchronous on-device classification. Uses the trained TF-IDF + Logistic Regression
 * model if loaded, otherwise falls back to deterministic Indian merchant rules.
 */
export function classifyTransactionSync(
  narration: string,
  merchant?: string
): TxnClassificationResult {
  const combined = merchant && !narration.toLowerCase().includes(merchant.toLowerCase())
    ? `${merchant} ${narration}`
    : narration;

  if (!loadedModel || !vocabIndex) {
    return fallbackKeywordClassify(combined);
  }

  const feats = extractFeatures(combined);
  if (feats.length === 0) {
    return mapRawLabelToResult('OTHER_EXPENSE', 50, true);
  }

  const counts = new Map<number, number>();
  for (const f of feats) {
    const idx = vocabIndex.get(f);
    if (idx !== undefined) {
      counts.set(idx, (counts.get(idx) ?? 0) + 1);
    }
  }

  if (counts.size === 0) {
    return fallbackKeywordClassify(combined);
  }

  const { idf, weights, bias, labels, temperature = 1.0, abstainThreshold = 0.55 } = loadedModel;
  const sparseIndices: number[] = [];
  const sparseValues: number[] = [];
  let normSq = 0;

  counts.forEach((cnt, idx) => {
    const val = (1.0 + Math.log(cnt)) * idf[idx];
    sparseIndices.push(idx);
    sparseValues.push(val);
    normSq += val * val;
  });

  const norm = Math.sqrt(normSq);
  if (norm === 0) {
    return fallbackKeywordClassify(combined);
  }
  for (let i = 0; i < sparseValues.length; i++) {
    sparseValues[i] /= norm;
  }

  const numClasses = labels.length;
  const logits = new Array<number>(numClasses);
  let maxLogit = -Infinity;

  for (let c = 0; c < numClasses; c++) {
    const wRow = weights[c];
    let z = bias[c];
    for (let k = 0; k < sparseIndices.length; k++) {
      z += wRow[sparseIndices[k]] * sparseValues[k];
    }
    z /= temperature;
    logits[c] = z;
    if (z > maxLogit) maxLogit = z;
  }

  let sumExp = 0;
  let bestIdx = 0;
  let bestLogit = -Infinity;
  for (let c = 0; c < numClasses; c++) {
    const e = Math.exp(logits[c] - maxLogit);
    sumExp += e;
    if (logits[c] > bestLogit) {
      bestLogit = logits[c];
      bestIdx = c;
    }
  }

  const prob = Math.exp(bestLogit - maxLogit) / sumExp;
  const rawLabel = labels[bestIdx];
  const abstained = prob < abstainThreshold;

  return mapRawLabelToResult(rawLabel, prob * 100, true, abstained);
}

/**
 * Async on-device classification that ensures the local model is loaded before predicting.
 */
export async function classifyTransaction(
  narration: string,
  merchant?: string
): Promise<TxnClassificationResult> {
  if (!isLocalTxnModelLoaded()) {
    await initLocalTxnClassifier();
  }
  return classifyTransactionSync(narration, merchant);
}
