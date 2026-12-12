/**
 * Quantra Google Pay UPI Statement Parser Engine
 * Handles Google Pay PDF/Text exports with 100% on-device parsing.
 * Auto-categorizes merchants, isolates RuPay cards vs Bank accounts,
 * detects Self-Transfers, deduplicates by UPI Transaction ID,
 * and reconciles Debits & Credits down to the paise.
 */

import { ExpenseCategory, PaymentMethod } from '@/types/finance';
import { ParsedTransactionResult } from '@/services/smsParserService';
import { classifyTransactionSync } from '@/services/localTxnClassifier';

export function normalizeDateToISO(dateStr: string): string {
  if (!dateStr) return new Date().toISOString().split('T')[0];
  const trimmed = dateStr.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;

  const cleaned = trimmed.replace(/,/g, '').trim();
  const parts = cleaned.split(/[\s\/-]+/);

  const monthMap: Record<string, string> = {
    jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
    jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12',
    january: '01', february: '02', march: '03', april: '04', june: '06',
    july: '07', august: '08', september: '09', october: '10', november: '11', december: '12',
  };

  if (parts.length === 3) {
    if (isNaN(Number(parts[1]))) {
      const day = parts[0].padStart(2, '0');
      const monKey = parts[1].toLowerCase().slice(0, 3);
      const mon = monthMap[monKey] || '01';
      const year = parts[2].length === 2 ? `20${parts[2]}` : parts[2];
      return `${year}-${mon}-${day}`;
    }
    if (parts[0].length === 4) {
      return `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`;
    }
    if (parts[2].length === 4) {
      return `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
    }
  }

  const parsed = new Date(dateStr);
  if (!isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  return trimmed;
}

export interface GPaySummary {
  period: string;
  totalSent: number;
  totalReceived: number;
  totalSelfTransfer: number;
  headerSent?: number;
  headerReceived?: number;
  reconciliationMatchPct?: number;
  accountPhone: string;
  accountEmail: string;
}

export function isGooglePayStatement(text: string): boolean {
  return (
    text.includes('Google Pay') ||
    (text.includes('Transaction statement') && text.includes('UPI Transaction ID:')) ||
    (text.includes('UPI Transaction ID:') && /(?:Paid to|Received from|Self transfer to)\s+/i.test(text))
  );
}

/**
 * Strictly parses a standalone currency token like "₹5,91,719.53" or "₹350" or "Rs. 1,916".
 * Rejects UPI IDs (12 digits), phone numbers, and bank last-4 digits.
 */
function parseStrictCurrencyAmount(token: string): number {
  const trimmed = token.trim();
  if (!/^(?:₹|Rs\.?|INR)?\s*[\d,]+(?:\.\d{1,2})?$/i.test(trimmed)) return 0;
  // Reject bare 4-digit bank codes or >= 10-digit IDs when there is no ₹/Rs prefix and no comma/decimal
  const hasCurrencyMarker = /₹|Rs\.?|INR|,|\./i.test(trimmed);
  const digitsOnly = trimmed.replace(/[^0-9]/g, '');
  if (!hasCurrencyMarker && (digitsOnly.length >= 9 || (digitsOnly.length === 4 && /^0/.test(digitsOnly)))) {
    return 0;
  }
  const num = parseFloat(trimmed.replace(/[^0-9.]/g, ''));
  return Number.isFinite(num) && num > 0 && num <= 100_000_000 ? num : 0;
}

export function categorizeIndianUpiMerchant(entityName: string): ExpenseCategory {
  const ml = classifyTransactionSync(entityName);
  if (ml.usedModel && ml.category !== 'OTHER_EXPENSE') return ml.category;
  const lowerName = entityName.toLowerCase();

  if (
    /food|dining|restaurant|hotel|mess|briyani|biryani|shawarma|tiffin|bakery|cakes|sweets|juice|coffee|tea|cafe|kadai|soups|chicken|mutton|fish|meat|kitchen|dosa|idli|snack|eats|swiggy|zomato|fb cakes|pizza|burger|vilas|kebabs|tender|crescent|cool bar|amirtham|catering|canteen|milk/i.test(
      lowerName
    )
  ) {
    return 'FOOD_DINING';
  }
  if (
    /hospital|pharmacy|medical|medicals|scans|doctor|clinic|apollo|lab|health|dentist|dental|diagno|care|medicine|pharma|kauvery|cancer institute|\bdr\b/i.test(
      lowerName
    )
  ) {
    return 'HEALTHCARE_INSURANCE';
  }
  if (
    /petrol|fuel|filling|hpcl|bpcl|iocl|shell|redbus|bus|train|irctc|ticket|auto|uber|ola|fastag|toll|parking|motors|honda|hero|yamaha|automobiles|bike service|puncher|pucher|tyre|car accessories|travels/i.test(
      lowerName
    )
  ) {
    return 'TRAVEL_COMMUTE';
  }
  if (
    /airtel|jio|\bvi\b|vodafone|bsnl|tangedco|electricity|eb bill|water|recharge|dth|broadband|wifi|act fibernet|tata play|gas|cylinder|indane|bharat gas|aadhar|panchayat|e sevai/i.test(
      lowerName
    )
  ) {
    return 'UTILITIES_BILLS';
  }
  if (
    /store|stores|supermarket|mart|shop|fancy|gift|gifts|mall|silks|textiles|clothing|dress|fashion|jewel|maalgai|maaligai|thanga|watch|shoes|footwear|electricals|hardwares|aquarium|cubes|zepto|blinkit|instamart|amazon|flipkart|myntra|ajio|zara|croma|reliance|tata cliq|groceries|provision|angadi|retail|vegg|vegetables|fruits|friuts|arisi mandi|hyper|westside|trent/i.test(
      lowerName
    )
  ) {
    return 'SHOPPING_LIFESTYLE';
  }
  if (/manappuram|muthoot|bajaj|finance|loan|cars24|emi|chits|credit card/i.test(lowerName)) {
    return 'EMI_LOANS';
  }
  if (/theatre|movie|cinema|bookmyshow|mayajaal|pvr|inox|netflix|prime|hotstar|spotify|youtube|dine n fun/i.test(lowerName)) {
    return 'ENTERTAINMENT_SUBS';
  }
  return 'OTHER_EXPENSE';
}

export function parseGooglePayStatement(text: string): {
  transactions: ParsedTransactionResult[];
  summary: GPaySummary;
} {
  const dateRegex = /(\d{2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec),?\s+\d{4})/i;
  const timeRegex = /(\d{2}:\d{2}\s*(?:AM|PM))/i;
  const upiRegex = /UPI\s*Transaction\s*ID:\s*([0-9]{8,20})/i;

  // Flatten coordinate-separated cells (" | ") into sequential logical lines
  // so both raw PDF.js text and coordinate-reconstructed PDF.js text parse identically
  const rawLines = text
    .split(/\r?\n/)
    .flatMap((l) => l.split(/\s*\|\s*/))
    .map((l) => l.trim())
    .filter(Boolean);

  const transactions: ParsedTransactionResult[] = [];
  let accountPhone = '';
  let accountEmail = '';
  let period = '';
  let headerSent: number | undefined;
  let headerReceived: number | undefined;
  let totalSent = 0;
  let totalReceived = 0;
  let totalSelfTransfer = 0;

  // Header extraction (first 40 tokens)
  for (let i = 0; i < Math.min(rawLines.length, 40); i++) {
    const line = rawLines[i];
    const contactMatch = line.match(/(\d{10}),\s*([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/);
    if (contactMatch) {
      accountPhone = contactMatch[1];
      accountEmail = contactMatch[2];
    }
    if (line.toLowerCase().includes('transaction statement period') && rawLines[i + 1]) {
      period = rawLines[i + 1];
    }
    if (/^Sent$/i.test(line) && rawLines[i + 1]) {
      const amt = parseStrictCurrencyAmount(rawLines[i + 1]);
      if (amt > 0) headerSent = amt;
    }
    if (/^Received$/i.test(line) && rawLines[i + 1]) {
      const amt = parseStrictCurrencyAmount(rawLines[i + 1]);
      if (amt > 0) headerReceived = amt;
    }
  }

  interface RawTxn {
    date: string;
    time: string;
    action: string;
    entityName: string;
    upiId: string;
    paymentInfo: string;
    amount: number;
    type: 'DEBIT' | 'CREDIT' | 'TRANSFER';
  }

  const rawTxns: RawTxn[] = [];
  let current: RawTxn | null = null;

  for (let i = 0; i < rawLines.length; i++) {
    const line = rawLines[i];

    // Skip footer/page boilerplate lines
    if (
      /^Page\s+\d+\s+of\s+\d+$/i.test(line) ||
      /^Note:\s*This statement/i.test(line) ||
      /^Powered by/i.test(line) ||
      /^---PAGE---$/i.test(line)
    ) {
      continue;
    }

    const dMatch = line.match(dateRegex);
    if (dMatch && line.length < 28) {
      if (current && current.amount > 0 && current.entityName) {
        rawTxns.push(current);
      }
      const nextLine = rawLines[i + 1] || '';
      const tMatch = nextLine.match(timeRegex);
      current = {
        date: dMatch[1],
        time: tMatch ? tMatch[1] : '',
        action: '',
        entityName: '',
        upiId: '',
        paymentInfo: '',
        amount: 0,
        type: 'DEBIT',
      };
      if (tMatch) i++;
      continue;
    }

    if (!current) continue;

    // Preserve "| RuPay credit card" suffix split by pipe
    if (/^RuPay\s*credit\s*card$/i.test(line) && current.paymentInfo) {
      current.paymentInfo = `${current.paymentInfo} | ${line}`;
      continue;
    }

    if (!current.action) {
      if (/^Paid to\s+/i.test(line)) {
        current.action = 'Paid to';
        current.entityName = line.replace(/^Paid to\s+/i, '').trim();
        current.type = 'DEBIT';
      } else if (/^Received from\s+/i.test(line)) {
        current.action = 'Received from';
        current.entityName = line.replace(/^Received from\s+/i, '').trim();
        current.type = 'CREDIT';
      } else if (/^Self transfer to\s+/i.test(line)) {
        current.action = 'Self transfer to';
        current.entityName = line.replace(/^Self transfer to\s+/i, '').trim();
        current.type = 'TRANSFER';
      }
    } else if (upiRegex.test(line)) {
      current.upiId = line.match(upiRegex)![1];
    } else if (/^Paid by\s+/i.test(line) || (current.action && /^Paid to\s+/i.test(line))) {
      current.paymentInfo = line;
    } else if (!current.amount) {
      const strictAmt = parseStrictCurrencyAmount(line);
      if (strictAmt > 0) {
        current.amount = strictAmt;
      } else if (current.entityName && !current.upiId && !/^(Date|Transaction|Amount)/i.test(line)) {
        // Multi-line wrapped merchant name before UPI Transaction ID
        current.entityName = `${current.entityName} ${line}`.trim();
      }
    }
  }

  if (current && current.amount > 0 && current.entityName) {
    rawTxns.push(current);
  }

  // Deduplicate by UPI Transaction ID within the same statement
  const seenUpiIds = new Set<string>();

  rawTxns.forEach((raw, idx) => {
    if (raw.upiId) {
      if (seenUpiIds.has(raw.upiId)) return;
      seenUpiIds.add(raw.upiId);
    }

    const classified = classifyTransactionSync(`${raw.action} ${raw.entityName}`, raw.entityName);
    const category = classified.category !== 'OTHER_EXPENSE' ? classified.category : categorizeIndianUpiMerchant(raw.entityName);
    const lowerPayment = raw.paymentInfo.toLowerCase();

    let paymentMethod: PaymentMethod = 'UPI';
    if (lowerPayment.includes('credit card') || lowerPayment.includes('rupay')) {
      paymentMethod = 'CREDIT_CARD';
    } else if (lowerPayment.includes('bank')) {
      paymentMethod = 'NET_BANKING';
    }

    let accountRef = 'UPI';
    const bankMatch = raw.paymentInfo.match(/(?:Paid (?:by|to)\s+)(.+)$/i);
    if (bankMatch && bankMatch[1]) {
      accountRef = bankMatch[1].trim();
    }

    if (raw.type === 'DEBIT') {
      totalSent = Math.round((totalSent + raw.amount) * 100) / 100;
    } else if (raw.type === 'CREDIT') {
      totalReceived = Math.round((totalReceived + raw.amount) * 100) / 100;
    } else if (raw.type === 'TRANSFER') {
      totalSelfTransfer = Math.round((totalSelfTransfer + raw.amount) * 100) / 100;
    }

    const isoDate = normalizeDateToISO(raw.date);

    transactions.push({
      id: `gpay-${raw.upiId || `${idx}-${Date.now()}`}`,
      rawText: `${raw.action} ${raw.entityName} | ${raw.paymentInfo}${raw.upiId ? ` | UPI:${raw.upiId}` : ''}`,
      amount: raw.amount,
      type: raw.type === 'CREDIT' ? 'CREDIT' : 'DEBIT',
      merchant: raw.entityName.toUpperCase(),
      category: raw.type === 'TRANSFER' ? 'OTHER_EXPENSE' : category,
      paymentMethod,
      accountRef,
      date: isoDate,
      confidence: classified.usedModel ? classified.confidence : 97,
      sourceApp: 'Google Pay',
      referenceId: raw.upiId || undefined,
      isSelfTransfer: raw.type === 'TRANSFER' || classified.isSelfTransfer,
      isInvestment: classified.isInvestment,
    });
  });

  let reconciliationMatchPct: number | undefined;
  if (headerSent && headerSent > 0) {
    const diff = Math.abs(totalSent - headerSent);
    reconciliationMatchPct = Math.max(
      0,
      Math.round((1 - diff / Math.max(headerSent, 1)) * 10000) / 100
    );
  }

  return {
    transactions,
    summary: {
      period,
      totalSent,
      totalReceived,
      totalSelfTransfer,
      headerSent,
      headerReceived,
      reconciliationMatchPct,
      accountPhone,
      accountEmail,
    },
  };
}
