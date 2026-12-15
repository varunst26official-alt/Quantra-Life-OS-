/**
 * Quantra On-Device Physical Bill & Receipt OCR Parser
 * Runs 100% offline via Tesseract.js v7 (`/tesseract/`) + deterministic validation.
 * Strictly rejects unreadable or ambiguous receipts instead of fabricating amounts.
 */

import type { ParsedTransactionResult } from './smsParserService';
import { classifyTransactionSync } from './localTxnClassifier';
import { normalizeDateToISO } from './gpayStatementService';

export interface ReceiptOcrParseResult {
  ok: boolean;
  transaction?: ParsedTransactionResult;
  rawText: string;
  ocrConfidence: number;
  errorMessage?: string;
}

const HEADER_IGNORE_REGEX =
  /^(?:tax\s*invoice|cash\s*bill|retail\s*invoice|invoice|receipt|bill\s*of\s*supply|gstin|gst\s*no|tin|cin|fssai|sac|hsn|phone|ph|tel|mob|mobile|date|time|bill\s*no|bill\s*date|order\s*no|table|waiter|cashier|token|duplicate|original|welcome|thank\s*you|completed|payment\s*successful|transaction\s*successful)/i;

function extractTotalAmount(lines: string[]): { amount: number | null; matchedLine: string | null } {
  const totalLabelRegex =
    /\b(?:grand\s*total|net\s*(?:amount|amt|payable)|rounded\s*total|total\s*(?:amount|amt|payable|bill|due)?|amount\s*(?:paid|payable)|bill\s*amount|balance\s*due|final\s*amount)\b/i;

  let bestTotal: { amount: number; matchedLine: string } | null = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (totalLabelRegex.test(line)) {
      if (/\b(?:qty|quantity|items|nos|savings|discount|cgst|sgst|igst|vat)\b/i.test(line)) {
        continue;
      }
      const extractNums = (targetLine: string): number[] => {
        const nums: number[] = [];
        const amtRegex = /(?:₹|r\$|rs\.?|inr)?\s*([\d,]+(?:\.\d{1,2})?)/gi;
        let am: RegExpExecArray | null;
        while ((am = amtRegex.exec(targetLine)) !== null) {
          const n = parseFloat(am[1].replace(/,/g, ''));
          if (Number.isFinite(n) && n > 0 && n <= 10_000_000) {
            nums.push(n);
          }
        }
        return nums;
      };

      let nums = extractNums(line);
      if (nums.length === 0 && i + 1 < lines.length) {
        nums = extractNums(lines[i + 1]);
      }
      if (nums.length > 0) {
        bestTotal = { amount: nums[nums.length - 1], matchedLine: line };
      }
    }
  }

  if (bestTotal) return bestTotal;

  const currencyCandidates: Array<{ amount: number; line: string }> = [];
  for (const line of lines) {
    if (/\b(?:gstin|ph|tel|mob|phone|invoice|bill\s*no|ref|upi\s*id|utr)\b/i.test(line)) continue;
    const regex = /(?:₹|r\$|rs\.?|inr)\s*([\d,]+(?:\.\d{1,2})?)/gi;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(line)) !== null) {
      const val = parseFloat(m[1].replace(/,/g, ''));
      if (Number.isFinite(val) && val > 0 && val <= 10_000_000) {
        currencyCandidates.push({ amount: val, line });
      }
    }
  }

  if (currencyCandidates.length > 0) {
    currencyCandidates.sort((a, b) => b.amount - a.amount);
    return { amount: currencyCandidates[0].amount, matchedLine: currencyCandidates[0].line };
  }

  return { amount: null, matchedLine: null };
}

function extractMerchant(lines: string[], fullText = ''): string | null {
  const upiPaidToMatch = fullText.match(/(?:paid\s+to|transfer\s+to)\s+([A-Za-z0-9\s&.'-]{3,36})/i);
  if (upiPaidToMatch?.[1]) {
    const cleaned = upiPaidToMatch[1].replace(/\s+/g, ' ').trim();
    if (cleaned.length >= 3 && !HEADER_IGNORE_REGEX.test(cleaned)) {
      return cleaned.substring(0, 40).toUpperCase();
    }
  }

  for (const line of lines.slice(0, 10)) {
    const cleaned = line.replace(/[^A-Za-z0-9\s&.'-]/g, ' ').replace(/\s+/g, ' ').trim();
    if (cleaned.length < 3) continue;
    if (HEADER_IGNORE_REGEX.test(cleaned)) continue;
    if (/^\d+$/.test(cleaned)) continue;
    if (/^\d{1,2}[/-]\d{1,2}[/-]\d{2,4}/.test(cleaned)) continue;
    if ((cleaned.match(/[A-Za-z]/g) || []).length < 3) continue;
    return cleaned.substring(0, 40).toUpperCase();
  }
  return null;
}

function extractBillDate(rawText: string): string {
  const m = rawText.match(
    /\b(\d{1,2}[/-](?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|\d{1,2})[/-]\d{2,4}|\d{4}-\d{2}-\d{2})\b/i
  );
  if (m && m[1]) {
    const iso = normalizeDateToISO(m[1]);
    if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  }
  return new Date().toISOString().split('T')[0];
}

/**
 * Deterministic parser for OCR text extracted from a physical bill/receipt.
 * Strictly rejects unreadable or ambiguous inputs instead of inventing data.
 */
export function parseReceiptOcrText(
  rawText: string,
  ocrConfidence = 80
): ReceiptOcrParseResult {
  const trimmed = (rawText || '').trim();
  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 2);

  if (trimmed.length < 15 || lines.length < 2) {
    return {
      ok: false,
      rawText: trimmed,
      ocrConfidence,
      errorMessage: 'Bill/receipt is not parsable (insufficient readable text). Please upload a clearer photo or enter manually.',
    };
  }

  const { amount } = extractTotalAmount(lines);
  if (amount === null || amount <= 0) {
    return {
      ok: false,
      rawText: trimmed,
      ocrConfidence,
      errorMessage: 'Bill/receipt is not parsable (could not detect a valid total amount). No data was added.',
    };
  }

  // If OCR engine confidence is very low and there's no clear merchant, reject rather than guess
  const merchant = extractMerchant(lines, trimmed);
  if (ocrConfidence < 35 && !merchant) {
    return {
      ok: false,
      rawText: trimmed,
      ocrConfidence,
      errorMessage: 'Bill/receipt image quality is too low to parse reliably. Please retake the photo.',
    };
  }

  const finalMerchant = merchant || 'PHYSICAL RECEIPT';
  const classified = classifyTransactionSync(trimmed, finalMerchant);
  const date = extractBillDate(trimmed);

  return {
    ok: true,
    rawText: trimmed,
    ocrConfidence,
    transaction: {
      id: `ocr-bill-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      rawText: trimmed.slice(0, 300),
      amount,
      type: 'DEBIT',
      merchant: finalMerchant,
      category: classified.category,
      paymentMethod: /\b(upi|gpay|phonepe|paytm)\b/i.test(trimmed)
        ? 'UPI'
        : /\b(card|visa|master|rupay)\b/i.test(trimmed)
          ? 'CREDIT_CARD'
          : 'CASH',
      date,
      confidence: Math.min(98, Math.round((ocrConfidence + classified.confidence) / 2)),
      sourceApp: 'Receipt OCR',
      isSelfTransfer: classified.isSelfTransfer,
      isInvestment: classified.isInvestment,
    },
  };
}

/**
 * Runs 100% offline Tesseract.js v7 OCR on a physical bill/receipt image File.
 */
export async function parseReceiptImageFile(file: File): Promise<ReceiptOcrParseResult> {
  try {
    const { createWorker } = await import('tesseract.js');
    const origin =
      typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '';
    const worker = await createWorker('eng', 1, {
      workerPath: origin ? `${origin}/tesseract/worker.min.js` : '/tesseract/worker.min.js',
      corePath: origin
        ? `${origin}/tesseract/tesseract-core-simd-lstm.wasm.js`
        : '/tesseract/tesseract-core-simd-lstm.wasm.js',
      langPath: origin ? `${origin}/tesseract` : '/tesseract',
    });

    try {
      const result = await worker.recognize(file);
      const rawText = result?.data?.text || '';
      const conf = Number(result?.data?.confidence ?? 0);
      return parseReceiptOcrText(rawText, conf);
    } finally {
      await worker.terminate();
    }
  } catch (err: any) {
    return {
      ok: false,
      rawText: '',
      ocrConfidence: 0,
      errorMessage:
        err?.message || 'Bill/receipt OCR failed. Please try a clearer image or enter the expense manually.',
    };
  }
}
