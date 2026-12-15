/**
 * Quantra Unified Bank & UPI Statement Parser + Validation Engine
 * Supports:
 * - Bank Statement CSV/TSV (HDFC, SBI, ICICI, Axis, Kotak, Union Bank, Canara) with RFC-4180 quoted fields
 * - Bank Statement PDFs (coordinate-reconstructed rows + Running Balance cross-validation)
 * - PhonePe & Paytm UPI PDF/Text statements
 * - Strong deduplication (intra-batch + against existing ledger) & sanity validation
 */

import { ExpenseCategory, PaymentMethod } from '@/types/finance';
import { CURRENCY_CONFIGS } from '@/utils/formatters';
import { ParsedTransactionResult } from './smsParserService';
import { classifyTransactionSync } from './localTxnClassifier';
import { categorizeIndianUpiMerchant, normalizeDateToISO } from './gpayStatementService';

export interface ColumnMapping {
  dateCol: number;
  descCol: number;
  debitCol: number;
  creditCol: number;
  amountCol: number;
  typeCol: number;
  refCol: number;
  headerRowIndex: number;
}

export interface StatementValidationReport {
  validTransactions: ParsedTransactionResult[];
  duplicatesRemoved: number;
  invalidSkipped: number;
  selfTransfersCount: number;
  sourceLabel: string;
}

/**
 * RFC-4180 compliant single-line CSV/TSV splitter.
 * Properly preserves commas inside quoted currency values like "1,916.00".
 */
function splitDelimitedRow(line: string, delimiter: ',' | '\t' | ';'): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function cleanAmountValue(val: string | undefined): number {
  if (!val) return 0;
  const cleaned = val.replace(/["'₹,\s]|Rs\.?|INR/gi, '').trim();
  if (!cleaned || cleaned === '-' || cleaned === '--') return 0;
  const num = parseFloat(cleaned);
  return Number.isFinite(num) && num <= 100_000_000 ? num : 0;
}

function extractMerchantFromNarration(narration: string): string {
  const trimmed = narration.trim();
  const brandMatch = trimmed.match(
    /\b(SWIGGY|ZOMATO|UBER|OLA|RAPIDO|AMAZON|FLIPKART|ZEPTO|BLINKIT|INSTAMART|STARBUCKS|IOCL|BPCL|HPCL|APOLLO|TANGEDCO|BESCOM|INFOSYS|ZERODHA|GROWW|ANGEL\s*ONE|AIRTEL|JIO|NETFLIX|SPOTIFY|BOOKMYSHOW|REDBUS|IRCTC|DMART|RELIANCE)\b/i
  );
  if (brandMatch && brandMatch[1]) {
    return brandMatch[1].toUpperCase();
  }

  // UPI/DR/123456789012/MERCHANT NAME/BANK/...
  const upiSlashParts = trimmed.split('/').map((p) => p.trim()).filter(Boolean);
  if (/^UPI/i.test(trimmed) && upiSlashParts.length >= 4) {
    const candidate = upiSlashParts.find(
      (p) =>
        !/^(UPI|DR|CR|P2M|P2A|P2P|IMPS|NEFT|RTGS)$/i.test(p) &&
        !/^\d{6,}$/.test(p) &&
        /[A-Za-z]{2,}/.test(p)
    );
    if (candidate) return candidate.substring(0, 32).toUpperCase();
  }

  const toMatch = trimmed.match(/(?:paid\s+to|received\s+from|to|towards|vpa|at)\s+([A-Za-z0-9_\s&.-]{2,32})/i);
  if (toMatch && toMatch[1]) {
    return toMatch[1].trim().split(/[\/|]/)[0].substring(0, 32).toUpperCase();
  }

  return trimmed.replace(/[^A-Za-z0-9\s&.-]/g, ' ').replace(/\s+/g, ' ').trim().substring(0, 32).toUpperCase() || 'BANK TRANSACTION';
}

function detectPaymentMethod(narration: string): PaymentMethod {
  const lower = narration.toLowerCase();
  if (/upi|vpa|@|gpay|phonepe|paytm|bhim/i.test(lower)) return 'UPI';
  if (/credit\s*card|rupay|visa|mastercard|pos|ecom/i.test(lower)) return 'CREDIT_CARD';
  if (/atm|cash/i.test(lower)) return 'CASH';
  return 'NET_BANKING';
}

function extractRefIdFromNarration(narration: string): string | undefined {
  const m =
    narration.match(/(?:UTR|UPI(?:\s*Ref(?:\s*No)?)?|Txn\s*ID|Ref(?:\s*No)?)\s*[:\/\-]?\s*([A-Z0-9]{8,22})/i) ||
    narration.match(/\b(\d{12})\b/);
  return m ? m[1] : undefined;
}

function isSummaryOrBoilerplateLine(line: string): boolean {
  return /^(opening\s*balance|closing\s*balance|brought\s*forward|carried\s*forward|statement\s*summary|total\s*(?:debit|credit|amount)|page\s+\d+\s+of\s+\d+|note:|powered\s+by)/i.test(
    line.trim()
  );
}

/**
 * Parses Indian Bank Statement CSV/TSV files (HDFC, SBI, ICICI, Axis, Kotak, Union Bank, etc.)
 */
export function parseBankStatementCsv(csvContent: string): ParsedTransactionResult[] {
  const lines = csvContent.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) return [];

  const sample = lines.slice(0, 5).join('\n');
  const delimiter: ',' | '\t' | ';' =
    (sample.match(/\t/g)?.length || 0) > (sample.match(/,/g)?.length || 0)
      ? '\t'
      : (sample.match(/;/g)?.length || 0) > (sample.match(/,/g)?.length || 0)
      ? ';'
      : ',';

  let headerIndex = -1;
  let dateCol = -1;
  let descCol = -1;
  let debitCol = -1;
  let creditCol = -1;
  let amountCol = -1;
  let typeCol = -1;
  let refCol = -1;

  for (let i = 0; i < Math.min(lines.length, 20); i++) {
    const lower = lines[i].toLowerCase();
    if (
      (lower.includes('date') || lower.includes('txn dt')) &&
      (lower.includes('narration') ||
        lower.includes('description') ||
        lower.includes('particulars') ||
        lower.includes('remark') ||
        lower.includes('details'))
    ) {
      headerIndex = i;
      const headers = splitDelimitedRow(lines[i], delimiter).map((h) =>
        h.toLowerCase().replace(/["']/g, '')
      );
      dateCol = headers.findIndex((h) => h.includes('date') || h.includes('txn dt'));
      descCol = headers.findIndex(
        (h) =>
          h.includes('narration') ||
          h.includes('description') ||
          h.includes('particulars') ||
          h.includes('remark') ||
          h.includes('details')
      );
      debitCol = headers.findIndex((h) => h.includes('withdrawal') || h.includes('debit') || h === 'dr');
      creditCol = headers.findIndex((h) => h.includes('deposit') || h.includes('credit') || h === 'cr');
      amountCol = headers.findIndex((h) => h.includes('amount') || h === 'txn amt');
      typeCol = headers.findIndex((h) => h === 'type' || h === 'dr/cr' || h.includes('cr/dr'));
      refCol = headers.findIndex((h) => h.includes('ref') || h.includes('utr') || h.includes('chq'));
      break;
    }
  }

  if (headerIndex === -1) {
    headerIndex = 0;
    dateCol = 0;
    descCol = 1;
    debitCol = 2;
    creditCol = 3;
  }

  const results: ParsedTransactionResult[] = [];

  for (let i = headerIndex + 1; i < lines.length; i++) {
    const rawLine = lines[i];
    if (isSummaryOrBoilerplateLine(rawLine)) continue;

    const cells = splitDelimitedRow(rawLine, delimiter).map((c) => c.replace(/^["']|["']$/g, '').trim());
    if (cells.length < 2) continue;

    const rawDateCell = (cells[dateCol] || '').trim();
    const rawDate = rawDateCell.replace(/[T\s]+\d{1,2}:\d{2}(?::\d{2})?(?:\s*[AP]M)?Z?$/i, '').trim();
    if (!/\d{2,4}[-\/\s][A-Za-z0-9]{2,3}[-\/\s]\d{2,4}/.test(rawDate)) continue;
    const dateVal = normalizeDateToISO(rawDate);

    const narration = cells[descCol] || cells[1] || '';
    if (!narration || isSummaryOrBoilerplateLine(narration)) continue;

    let isDebit = true;
    let amount = 0;

    const debitAmt = debitCol >= 0 ? cleanAmountValue(cells[debitCol]) : 0;
    const creditAmt = creditCol >= 0 ? cleanAmountValue(cells[creditCol]) : 0;

    if (debitAmt > 0 || creditAmt > 0) {
      isDebit = debitAmt > 0;
      amount = isDebit ? debitAmt : creditAmt;
    } else if (amountCol >= 0) {
      const rawAmtStr = cells[amountCol] || '';
      const signed = parseFloat(rawAmtStr.replace(/["'₹,\s]|Rs\.?|INR/gi, ''));
      if (Number.isFinite(signed) && signed !== 0) {
        amount = Math.abs(signed);
        const typeStr = (typeCol >= 0 ? cells[typeCol] : rawAmtStr).toLowerCase();
        if (signed < 0 || /\b(dr|debit|withdrawal)\b/i.test(typeStr)) {
          isDebit = true;
        } else if (/\b(cr|credit|deposit)\b/i.test(typeStr)) {
          isDebit = false;
        }
      }
    }

    if (amount <= 0) continue;

    const classified = classifyTransactionSync(narration);
    const isSelfTransfer = classified.isSelfTransfer || /\b(self\s*transfer|internal\s*transfer|own\s*account)\b/i.test(narration);
    const category: ExpenseCategory = classified.category !== 'OTHER_EXPENSE' ? classified.category : categorizeIndianUpiMerchant(narration);
    const merchant = extractMerchantFromNarration(narration);
    const refId = (refCol >= 0 ? cells[refCol] : undefined) || extractRefIdFromNarration(narration);

    results.push({
      id: `stmt-${dateVal}-${amount}-${i}`,
      rawText: narration,
      amount,
      type: isDebit ? 'DEBIT' : 'CREDIT',
      merchant,
      category,
      paymentMethod: detectPaymentMethod(narration),
      date: dateVal,
      confidence: classified.usedModel ? classified.confidence : 95,
      sourceApp: 'Bank Statement CSV',
      referenceId: refId || undefined,
      isSelfTransfer,
      isInvestment: classified.isInvestment,
    });
  }

  return results;
}

/**
 * Parses a CSV/TSV bank statement using an explicit user-supplied column mapping.
 */
export function parseBankStatementCsvWithMapping(
  csvText: string,
  mapping: ColumnMapping
): ParsedTransactionResult[] {
  const lines = csvText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) return [];

  const firstSample = lines.slice(0, 10).join('\n');
  const delimiter: ',' | '\t' | ';' = firstSample.includes('\t')
    ? '\t'
    : (firstSample.match(/;/g)?.length || 0) > (firstSample.match(/,/g)?.length || 0)
      ? ';'
      : ',';

  const results: ParsedTransactionResult[] = [];
  for (let i = mapping.headerRowIndex + 1; i < lines.length; i++) {
    const rawLine = lines[i];
    if (isSummaryOrBoilerplateLine(rawLine)) continue;

    const cells = splitDelimitedRow(rawLine, delimiter).map((c) => c.replace(/^["']|["']$/g, '').trim());
    if (cells.length < 2) continue;

    const rawDateCell = (cells[mapping.dateCol] || '').trim();
    const rawDate = rawDateCell.replace(/[T\s]+\d{1,2}:\d{2}(?::\d{2})?(?:\s*[AP]M)?Z?$/i, '').trim();
    if (!/\d{2,4}[-\/\s][A-Za-z0-9]{2,3}[-\/\s]\d{2,4}/.test(rawDate)) continue;
    const dateVal = normalizeDateToISO(rawDate);

    const narration = cells[mapping.descCol] || '';
    if (!narration || isSummaryOrBoilerplateLine(narration)) continue;

    let isDebit = true;
    let amount = 0;

    const debitAmt = mapping.debitCol >= 0 ? cleanAmountValue(cells[mapping.debitCol]) : 0;
    const creditAmt = mapping.creditCol >= 0 ? cleanAmountValue(cells[mapping.creditCol]) : 0;

    if (debitAmt > 0 || creditAmt > 0) {
      isDebit = debitAmt > 0;
      amount = isDebit ? debitAmt : creditAmt;
    } else if (mapping.amountCol >= 0) {
      const rawAmtStr = cells[mapping.amountCol] || '';
      const signed = parseFloat(rawAmtStr.replace(/["'₹,\s]|Rs\.?|INR/gi, ''));
      if (Number.isFinite(signed) && signed !== 0) {
        amount = Math.abs(signed);
        const typeStr = (mapping.typeCol >= 0 ? cells[mapping.typeCol] : rawAmtStr).toLowerCase();
        if (signed < 0 || /\b(dr|debit|withdrawal)\b/i.test(typeStr)) {
          isDebit = true;
        } else if (/\b(cr|credit|deposit)\b/i.test(typeStr)) {
          isDebit = false;
        }
      }
    }

    if (amount <= 0) continue;

    const classified = classifyTransactionSync(narration);
    const isSelfTransfer = classified.isSelfTransfer || /\b(self\s*transfer|internal\s*transfer|own\s*account)\b/i.test(narration);
    const category: ExpenseCategory = classified.category !== 'OTHER_EXPENSE' ? classified.category : categorizeIndianUpiMerchant(narration);
    const merchant = extractMerchantFromNarration(narration);
    const refId = (mapping.refCol >= 0 ? cells[mapping.refCol] : undefined) || extractRefIdFromNarration(narration);

    results.push({
      id: `stmt-mapped-${dateVal}-${amount}-${i}`,
      rawText: narration,
      amount,
      type: isDebit ? 'DEBIT' : 'CREDIT',
      merchant,
      category,
      paymentMethod: detectPaymentMethod(narration),
      date: dateVal,
      confidence: classified.usedModel ? classified.confidence : 95,
      sourceApp: 'Mapped Bank Statement',
      referenceId: refId || undefined,
      isSelfTransfer,
      isInvestment: classified.isInvestment,
    });
  }

  return results;
}

export function isPhonePeOrPaytmStatement(text: string): boolean {
  return (
    /phonepe/i.test(text) ||
    /paytm/i.test(text) ||
    (/transaction\s*id/i.test(text) && /utr\s*no/i.test(text))
  );
}

/**
 * Parses PhonePe & Paytm UPI PDF/Text statements.
 */
export function parsePhonePeOrPaytmStatement(text: string): ParsedTransactionResult[] {
  const lines = text
    .split(/\r?\n/)
    .flatMap((l) => l.split(/\s*\|\s*/))
    .map((l) => l.trim())
    .filter(Boolean);

  const dateRegex =
    /^(\d{1,2}[-\/\s](?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|\d{1,2})[-\/\s,]*\d{2,4}|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{1,2},?\s+\d{4})/i;
  const results: ParsedTransactionResult[] = [];

  let curDate = '';
  let curMerchant = '';
  let curType: 'DEBIT' | 'CREDIT' = 'DEBIT';
  let curAmount = 0;
  let curRef = '';
  let curRaw: string[] = [];

  const flush = (idx: number) => {
    if (curDate && curAmount > 0 && curMerchant) {
      const isoDate = normalizeDateToISO(curDate);
      const classified = classifyTransactionSync(curRaw.join(' '), curMerchant);
      const isSelf = classified.isSelfTransfer || /\b(self\s*transfer|own\s*account)\b/i.test(curMerchant);
      const category = classified.category !== 'OTHER_EXPENSE' ? classified.category : categorizeIndianUpiMerchant(curMerchant);
      results.push({
        id: `upi-${curRef || `${isoDate}-${curAmount}-${idx}`}`,
        rawText: curRaw.join(' | '),
        amount: curAmount,
        type: curType,
        merchant: curMerchant.toUpperCase().substring(0, 40),
        category,
        paymentMethod: 'UPI',
        date: isoDate,
        confidence: classified.usedModel ? classified.confidence : 94,
        sourceApp: /paytm/i.test(text) ? 'Paytm UPI' : 'PhonePe UPI',
        referenceId: curRef || undefined,
        isSelfTransfer: isSelf,
        isInvestment: classified.isInvestment,
      });
    }
    curMerchant = '';
    curAmount = 0;
    curRef = '';
    curRaw = [];
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (isSummaryOrBoilerplateLine(line)) continue;

    const dMatch = line.match(dateRegex);
    if (dMatch && line.length < 32) {
      flush(i);
      curDate = dMatch[1];
      curRaw.push(line);
      continue;
    }

    if (!curDate) continue;
    curRaw.push(line);

    if (/^(?:Paid to|Money sent to|Transfer to)\s+/i.test(line)) {
      curMerchant = line.replace(/^(?:Paid to|Money sent to|Transfer to)\s+/i, '').trim();
      curType = 'DEBIT';
    } else if (/^(?:Received from|Money received from|Refund from)\s+/i.test(line)) {
      curMerchant = line.replace(/^(?:Received from|Money received from|Refund from)\s+/i, '').trim();
      curType = 'CREDIT';
    } else if (/^DEBIT$/i.test(line)) {
      curType = 'DEBIT';
    } else if (/^CREDIT$/i.test(line)) {
      curType = 'CREDIT';
    } else if (/(?:Transaction\s*ID|UTR\s*No|UPI\s*Ref\s*No)\s*[:\-]?\s*([A-Z0-9]{8,24})/i.test(line)) {
      curRef = line.match(/(?:Transaction\s*ID|UTR\s*No|UPI\s*Ref\s*No)\s*[:\-]?\s*([A-Z0-9]{8,24})/i)![1];
    } else if (!curAmount) {
      const amtMatch = line.match(/^([+-])?\s*(?:₹|Rs\.?|INR)\s*([\d,]+(?:\.\d{1,2})?)$/i);
      if (amtMatch) {
        if (amtMatch[1] === '+') curType = 'CREDIT';
        if (amtMatch[1] === '-') curType = 'DEBIT';
        curAmount = cleanAmountValue(amtMatch[2]);
      }
    }
  }
  flush(lines.length);

  return results;
}

/**
 * Parses coordinate-reconstructed Indian Bank Statement PDF text
 * (HDFC, SBI, ICICI, Axis, Kotak, Union Bank, Canara, etc.)
 * Uses Running Balance cross-validation when balance column is present.
 */
export function parseBankStatementPdfText(text: string): ParsedTransactionResult[] {
  if (isPhonePeOrPaytmStatement(text)) {
    const upiTxns = parsePhonePeOrPaytmStatement(text);
    if (upiTxns.length > 0) return upiTxns;
  }

  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const datePrefixRegex = /^(\d{2}[-\/]\d{2}[-\/]\d{2,4}|\d{2}[-\/\s](?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[-\/\s,]*\d{2,4})/i;

  interface RawBankRow {
    date: string;
    narration: string;
    amounts: number[];
    explicitDrCr?: 'DEBIT' | 'CREDIT';
  }

  const rows: RawBankRow[] = [];
  let current: RawBankRow | null = null;

  for (const line of lines) {
    if (isSummaryOrBoilerplateLine(line) || /^---PAGE---$/i.test(line)) continue;

    const dMatch = line.match(datePrefixRegex);
    if (dMatch) {
      if (current && current.amounts.length > 0) rows.push(current);
      const rest = line.slice(dMatch[0].length).trim();
      const drCrMatch = rest.match(/\b(DR|CR|DEBIT|CREDIT)\b/i);
      const explicitDrCr = drCrMatch
        ? /CR|CREDIT/i.test(drCrMatch[1])
          ? 'CREDIT'
          : 'DEBIT'
        : undefined;

      // Extract formatted monetary tokens (must contain decimal or comma or currency marker to avoid picking ref IDs)
      const amtTokens = rest.match(/(?:₹|Rs\.?\s*)?[\d,]+\.\d{2}\b|(?:₹|Rs\.?)\s*[\d,]+/gi) || [];
      const amounts = amtTokens.map((t) => cleanAmountValue(t)).filter((n) => n > 0);
      const narration = rest
        .replace(/(?:₹|Rs\.?\s*)?[\d,]+\.\d{2}\b/g, ' ')
        .replace(/\|/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

      current = {
        date: dMatch[1],
        narration,
        amounts,
        explicitDrCr,
      };
    } else if (current) {
      // Continuation line of narration or trailing amount/balance
      const amtTokens = line.match(/(?:₹|Rs\.?\s*)?[\d,]+\.\d{2}\b/gi) || [];
      if (amtTokens.length > 0) {
        current.amounts.push(...amtTokens.map((t) => cleanAmountValue(t)).filter((n) => n > 0));
      }
      const extraText = line
        .replace(/(?:₹|Rs\.?\s*)?[\d,]+\.\d{2}\b/g, ' ')
        .replace(/\|/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (extraText && !/^(date|narration|particulars|debit|credit|balance)/i.test(extraText)) {
        current.narration = `${current.narration} ${extraText}`.trim();
      }
    }
  }
  if (current && current.amounts.length > 0) rows.push(current);

  const results: ParsedTransactionResult[] = [];
  let prevBalance: number | null = null;

  rows.forEach((row, idx) => {
    if (row.amounts.length === 0 || !row.narration || isSummaryOrBoilerplateLine(row.narration)) {
      return;
    }

    let amount = row.amounts[0];
    let type: 'DEBIT' | 'CREDIT' = row.explicitDrCr || 'DEBIT';
    let currBalance: number | null = null;

    if (row.amounts.length >= 2) {
      // Last numeric column on Indian bank PDFs is typically Running Balance
      currBalance = row.amounts[row.amounts.length - 1];
      amount = row.amounts[0];

      // Deterministic Running Balance cross-validation
      if (prevBalance !== null) {
        if (Math.abs(prevBalance - amount - currBalance) <= 0.05) {
          type = 'DEBIT';
        } else if (Math.abs(prevBalance + amount - currBalance) <= 0.05) {
          type = 'CREDIT';
        }
      }
    }

    if (currBalance !== null) {
      prevBalance = currBalance;
    }

    if (!row.explicitDrCr && prevBalance === null) {
      if (/\b(CR|CREDIT|SALARY|REFUND|RECEIVED|DEPOSIT|INTEREST)\b/i.test(row.narration)) {
        type = 'CREDIT';
      }
    }

    const isoDate = normalizeDateToISO(row.date);
    const classified = classifyTransactionSync(row.narration);
    const isSelfTransfer = classified.isSelfTransfer || /\b(self\s*transfer|own\s*account|internal\s*transfer)\b/i.test(row.narration);
    const category: ExpenseCategory = classified.category !== 'OTHER_EXPENSE' ? classified.category : categorizeIndianUpiMerchant(row.narration);

    results.push({
      id: `bankpdf-${isoDate}-${amount}-${idx}`,
      rawText: row.narration,
      amount,
      type,
      merchant: extractMerchantFromNarration(row.narration),
      category,
      paymentMethod: detectPaymentMethod(row.narration),
      date: isoDate,
      confidence: currBalance !== null ? 96 : classified.confidence,
      sourceApp: 'Bank Statement PDF',
      referenceId: extractRefIdFromNarration(row.narration),
      isSelfTransfer,
      isInvestment: classified.isInvestment,
    });
  });

  return results;
}

export interface ExistingLedgerRecord {
  date: string;
  amount?: number;
  title?: string;
  source?: string;
  merchant?: string;
  notes?: string;
  description?: string;
}

/**
 * Strong Data Validation & Deduplication Layer.
 * - Rejects invalid dates, <=0 or absurd amounts, and boilerplate/total rows.
 * - Deduplicates within the imported file AND against existing expenses/incomes in useFinanceStore.
 */
export function validateAndDeduplicateStatementTransactions(
  incoming: ParsedTransactionResult[],
  existingTransactions: ExistingLedgerRecord[] = [],
  sourceLabel = 'Statement'
): StatementValidationReport {
  const seenRefs = new Set<string>();
  const seenSignatures = new Set<string>();

  for (const tx of existingTransactions) {
    const noteText = tx.notes || tx.description || '';
    const refMatch = noteText.match(/UPI:([A-Z0-9]{8,24})/i);
    if (refMatch) seenRefs.add(refMatch[1].toUpperCase());
    const label = (tx.title || tx.source || tx.merchant || '').trim().toUpperCase().slice(0, 20);
    if (tx.date && label && typeof tx.amount === 'number') {
      seenSignatures.add(`${tx.date}|${Number(tx.amount).toFixed(2)}|${label}`);
      // Also index USD->INR converted amount so store-saved USD expenses match INR statements
      seenSignatures.add(`${tx.date}|${Math.round(Number(tx.amount) * CURRENCY_CONFIGS.INR.rateFromUSD).toFixed(2)}|${label}`);
    }
  }

  const validTransactions: ParsedTransactionResult[] = [];
  let duplicatesRemoved = 0;
  let invalidSkipped = 0;
  let selfTransfersCount = 0;

  for (const item of incoming) {
    if (
      !Number.isFinite(item.amount) ||
      item.amount <= 0 ||
      item.amount > 100_000_000 ||
      !/^\d{4}-\d{2}-\d{2}$/.test(item.date) ||
      !item.merchant ||
      isSummaryOrBoilerplateLine(item.merchant)
    ) {
      invalidSkipped++;
      continue;
    }

    const refKey = item.referenceId ? item.referenceId.trim().toUpperCase() : '';
    const sigKey = `${item.date}|${item.amount.toFixed(2)}|${item.merchant
      .trim()
      .toUpperCase()
      .slice(0, 20)}`;

    if ((refKey && seenRefs.has(refKey)) || seenSignatures.has(sigKey)) {
      duplicatesRemoved++;
      continue;
    }

    if (refKey) seenRefs.add(refKey);
    seenSignatures.add(sigKey);

    if (item.isSelfTransfer) {
      selfTransfersCount++;
    }

    validTransactions.push(item);
  }

  return {
    validTransactions,
    duplicatesRemoved,
    invalidSkipped,
    selfTransfersCount,
    sourceLabel,
  };
}

/**
 * Parses OFX/QFX, QIF, and JSON bank/fintech statement exports 100% on-device.
 */
export function parseStructuredBankStatement(text: string): ParsedTransactionResult[] {
  const trimmed = (text || '').trim();
  if (!trimmed) return [];

  // 1. OFX / QFX (<STMTTRN> blocks)
  if (/<STMTTRN>/i.test(trimmed)) {
    const blocks = trimmed.split(/<STMTTRN>/i).slice(1);
    const results: ParsedTransactionResult[] = [];
    blocks.forEach((blk, idx) => {
      const endIdx = blk.search(/<\/STMTTRN>/i);
      const body = endIdx >= 0 ? blk.slice(0, endIdx) : blk;
      const getTag = (tag: string) => {
        const m = body.match(new RegExp(`<${tag}>([^<\\r\\n]+)`, 'i'));
        return m ? m[1].trim() : '';
      };
      const rawAmt = parseFloat(getTag('TRNAMT').replace(/,/g, ''));
      if (!Number.isFinite(rawAmt) || rawAmt === 0) return;

      const rawDt = getTag('DTPOSTED');
      const isoDate = /^\d{8}/.test(rawDt)
        ? `${rawDt.slice(0, 4)}-${rawDt.slice(4, 6)}-${rawDt.slice(6, 8)}`
        : normalizeDateToISO(rawDt);

      const trnType = getTag('TRNTYPE').toUpperCase();
      const isDebit = rawAmt < 0 || trnType === 'DEBIT' || trnType === 'POS' || trnType === 'ATM';
      const narration = [getTag('NAME'), getTag('MEMO')].filter(Boolean).join(' - ') || 'Bank Transaction';
      const refId = getTag('FITID') || getTag('REFNUM') || extractRefIdFromNarration(narration);
      const classified = classifyTransactionSync(narration);

      results.push({
        id: `ofx-${isoDate}-${Math.abs(rawAmt)}-${idx}`,
        rawText: narration,
        amount: Math.abs(rawAmt),
        type: isDebit ? 'DEBIT' : 'CREDIT',
        merchant: extractMerchantFromNarration(narration),
        category: classified.category !== 'OTHER_EXPENSE' ? classified.category : categorizeIndianUpiMerchant(narration),
        paymentMethod: detectPaymentMethod(narration),
        date: isoDate,
        confidence: 96,
        sourceApp: 'OFX Statement',
        referenceId: refId || undefined,
        isSelfTransfer: classified.isSelfTransfer,
        isInvestment: classified.isInvestment,
      });
    });
    return results;
  }

  // 2. QIF (!Type:Bank / !Type:CCard)
  if (/^!Type:/im.test(trimmed)) {
    const records = trimmed.split(/\r?\n\^\s*(?:\r?\n|$)/);
    const results: ParsedTransactionResult[] = [];
    records.forEach((rec, idx) => {
      const lines = rec.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      let rawDate = '';
      let rawAmt = 0;
      let payee = '';
      let memo = '';
      for (const l of lines) {
        if (l.startsWith('D')) rawDate = l.slice(1).trim();
        else if (l.startsWith('T') || l.startsWith('U')) rawAmt = parseFloat(l.slice(1).replace(/,/g, ''));
        else if (l.startsWith('P')) payee = l.slice(1).trim();
        else if (l.startsWith('M')) memo = l.slice(1).trim();
      }
      if (!rawDate || !Number.isFinite(rawAmt) || rawAmt === 0) return;
      const dateVal = normalizeDateToISO(rawDate);
      const narration = [payee, memo].filter(Boolean).join(' - ') || 'QIF Entry';
      const classified = classifyTransactionSync(narration);

      results.push({
        id: `qif-${dateVal}-${Math.abs(rawAmt)}-${idx}`,
        rawText: narration,
        amount: Math.abs(rawAmt),
        type: rawAmt < 0 ? 'DEBIT' : 'CREDIT',
        merchant: extractMerchantFromNarration(narration),
        category: classified.category !== 'OTHER_EXPENSE' ? classified.category : categorizeIndianUpiMerchant(narration),
        paymentMethod: detectPaymentMethod(narration),
        date: dateVal,
        confidence: 94,
        sourceApp: 'QIF Statement',
        referenceId: extractRefIdFromNarration(narration) || undefined,
        isSelfTransfer: classified.isSelfTransfer,
        isInvestment: classified.isInvestment,
      });
    });
    return results;
  }

  // 3. JSON array of transaction objects
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const parsedJson = JSON.parse(trimmed);
      const arr: any[] = Array.isArray(parsedJson)
        ? parsedJson
        : Array.isArray(parsedJson?.transactions)
          ? parsedJson.transactions
          : Array.isArray(parsedJson?.entries)
            ? parsedJson.entries
            : [];
      const results: ParsedTransactionResult[] = [];
      arr.forEach((row, idx) => {
        if (!row || typeof row !== 'object') return;
        const rawDate = String(row.date || row.txnDate || row.transactionDate || row.postedAt || '').trim();
        const narration = String(row.narration || row.description || row.merchant || row.title || row.memo || '').trim();
        const debitVal = cleanAmountValue(String(row.debit ?? row.withdrawal ?? ''));
        const creditVal = cleanAmountValue(String(row.credit ?? row.deposit ?? ''));
        const signedVal = parseFloat(String(row.amount ?? row.value ?? '').replace(/[₹,\s]/g, ''));

        let amount = 0;
        let isDebit = true;
        if (debitVal > 0 || creditVal > 0) {
          isDebit = debitVal > 0;
          amount = isDebit ? debitVal : creditVal;
        } else if (Number.isFinite(signedVal) && signedVal !== 0) {
          amount = Math.abs(signedVal);
          const tStr = String(row.type || row.drCr || '').toUpperCase();
          isDebit = signedVal < 0 || tStr.includes('DEBIT') || tStr === 'DR';
          if (tStr.includes('CREDIT') || tStr === 'CR') isDebit = false;
        }

        if (!rawDate || !narration || amount <= 0) return;
        const dateVal = normalizeDateToISO(rawDate.replace(/[T\s]+\d{1,2}:\d{2}.*$/, ''));
        const classified = classifyTransactionSync(narration);
        const refId = String(row.referenceId || row.ref || row.utr || row.id || '').trim() || extractRefIdFromNarration(narration);

        results.push({
          id: `json-${dateVal}-${amount}-${idx}`,
          rawText: narration,
          amount,
          type: isDebit ? 'DEBIT' : 'CREDIT',
          merchant: extractMerchantFromNarration(narration),
          category: classified.category !== 'OTHER_EXPENSE' ? classified.category : categorizeIndianUpiMerchant(narration),
          paymentMethod: detectPaymentMethod(narration),
          date: dateVal,
          confidence: 95,
          sourceApp: 'JSON Statement',
          referenceId: refId || undefined,
          isSelfTransfer: classified.isSelfTransfer,
          isInvestment: classified.isInvestment,
        });
      });
      return results;
    } catch {
      return [];
    }
  }

  return [];
}
