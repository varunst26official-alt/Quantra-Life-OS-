/**
 * Quantra Smart Ingestion Engine - SMS & Notification Parser
 * Calibrated specifically for Indian Banking, UPI, Credit Cards, and Merchant SMS formats.
 * 100% On-Device & Offline-First.
 */

import { ExpenseCategory, PaymentMethod } from '@/types/finance';
import { classifyTransactionSync } from './localTxnClassifier';
import { normalizeDateToISO } from './gpayStatementService';

export interface ParsedTransactionResult {
  id: string;
  rawText: string;
  amount: number;
  type: 'DEBIT' | 'CREDIT' | 'INVESTMENT_BUY' | 'INVESTMENT_SELL';
  merchant: string;
  category: ExpenseCategory;
  paymentMethod: PaymentMethod;
  accountRef?: string;
  date: string;
  confidence: number; // 0 - 100
  sourceApp?: string;
  isDuplicate?: boolean;
  referenceId?: string;
  isSelfTransfer?: boolean;
  isInvestment?: boolean;
}

// Category keyword mappings for Indian retail & online commerce
const CATEGORY_MAP: Record<string, ExpenseCategory> = {
  // Food & Dining
  swiggy: 'FOOD_DINING',
  zomato: 'FOOD_DINING',
  eats: 'FOOD_DINING',
  mcdonalds: 'FOOD_DINING',
  starbucks: 'FOOD_DINING',
  dominos: 'FOOD_DINING',
  chaipoint: 'FOOD_DINING',
  restaurant: 'FOOD_DINING',
  cafe: 'FOOD_DINING',

  // Shopping & Lifestyle
  amazon: 'SHOPPING_LIFESTYLE',
  flipkart: 'SHOPPING_LIFESTYLE',
  myntra: 'SHOPPING_LIFESTYLE',
  ajio: 'SHOPPING_LIFESTYLE',
  zara: 'SHOPPING_LIFESTYLE',
  reliance: 'SHOPPING_LIFESTYLE',
  croma: 'SHOPPING_LIFESTYLE',
  blinkit: 'SHOPPING_LIFESTYLE',
  zepto: 'SHOPPING_LIFESTYLE',
  instamart: 'SHOPPING_LIFESTYLE',

  // Travel & Commute
  uber: 'TRAVEL_COMMUTE',
  ola: 'TRAVEL_COMMUTE',
  rapido: 'TRAVEL_COMMUTE',
  irctc: 'TRAVEL_COMMUTE',
  makemytrip: 'TRAVEL_COMMUTE',
  indigo: 'TRAVEL_COMMUTE',
  petrol: 'TRAVEL_COMMUTE',
  fuel: 'TRAVEL_COMMUTE',
  iocl: 'TRAVEL_COMMUTE',
  bpcl: 'TRAVEL_COMMUTE',

  // Utilities & Bills
  bescom: 'UTILITIES_BILLS',
  tneb: 'UTILITIES_BILLS',
  jio: 'UTILITIES_BILLS',
  airtel: 'UTILITIES_BILLS',
  vi: 'UTILITIES_BILLS',
  broadband: 'UTILITIES_BILLS',
  actcorp: 'UTILITIES_BILLS',
  electricity: 'UTILITIES_BILLS',
  water: 'UTILITIES_BILLS',
  gas: 'UTILITIES_BILLS',

  // Healthcare
  apollo: 'HEALTHCARE_INSURANCE',
  pharmeasy: 'HEALTHCARE_INSURANCE',
  '1mg': 'HEALTHCARE_INSURANCE',
  hospital: 'HEALTHCARE_INSURANCE',
  medplus: 'HEALTHCARE_INSURANCE',

  // Entertainment
  netflix: 'ENTERTAINMENT_SUBS',
  spotify: 'ENTERTAINMENT_SUBS',
  prime: 'ENTERTAINMENT_SUBS',
  hotstar: 'ENTERTAINMENT_SUBS',
  pvr: 'ENTERTAINMENT_SUBS',
  inox: 'ENTERTAINMENT_SUBS',
  bookmyshow: 'ENTERTAINMENT_SUBS',
};

const NON_TXN_SMS_REGEX =
  /\b(?:otp|one\s*time\s*password|verification\s*code|do\s*not\s*share|pre-?approved|apply\s+now|eligible\s+for|get\s+(?:instant\s+)?loan|offer\s+valid|win\s+cashback|failed|declined|unsuccessful|could\s+not\s+be\s+processed|insufficient\s+funds|requested\s+money)\b/i;

const TXN_ACTION_VERB_REGEX =
  /\b(?:debited|credited|spent|paid|sent|received|withdrawn|deposited|refund|charged|deducted|transferred|bought|sold|allotted|executed|autopay|emi|sip)\b/i;

function extractSmsDate(smsText: string): string {
  const m = smsText.match(
    /\b(\d{4}-\d{2}-\d{2}|\d{1,2}[-\/](?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*[-\/]\d{2,4}|\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{2,4}|\d{1,2}[-\/]\d{1,2}[-\/]\d{2,4})\b/i
  );
  if (m && m[1]) {
    const iso = normalizeDateToISO(m[1]);
    if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  }
  return new Date().toISOString().split('T')[0];
}

function extractSmsRefId(smsText: string): string | undefined {
  const m = smsText.match(
    /(?:upi\s*ref(?:\s*no\.?)?|utr(?:\s*no\.?)?|txn\s*(?:id|ref)|ref(?:\s*no\.?)?)\s*[:#\-]?\s*([A-Z0-9]{6,24})/i
  );
  return m?.[1]?.toUpperCase();
}

/**
 * Main regex & heuristic parser for all Indian banking, UPI, Card, EMI, ATM & Demat SMS formats.
 */
export function parseFinancialSms(smsText: string): ParsedTransactionResult | null {
  const clean = smsText.trim();
  if (!clean || clean.length < 15) return null;

  if (NON_TXN_SMS_REGEX.test(clean) && !/\b(?:debited|credited|spent|paid|withdrawn)\b/i.test(clean)) {
    return null;
  }
  if (/\b(?:failed|declined|unsuccessful|insufficient\s+funds)\b/i.test(clean)) {
    return null;
  }
  if (!TXN_ACTION_VERB_REGEX.test(clean)) {
    return null;
  }

  const textWithoutBal = clean.replace(
    /(?:avl\.?\s*(?:bal|lmt|limit)|available\s*(?:balance|limit)|clear\s*bal|total\s*bal|bal(?:ance)?)\s*[:\-]?\s*(?:₹|rs\.?|inr)?\s*[\d,]+(?:\.\d{1,2})?/gi,
    ' '
  );

  const amountRegex =
    /(?:₹|rs\.?|inr)\s*[:\-]?\s*([\d,]+(?:\.\d{1,2})?)|(?:debited|credited|spent|paid|withdrawn)\s+(?:by|for|with|of)\s+(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d{1,2})?)/i;
  const amountMatch = textWithoutBal.match(amountRegex);
  if (!amountMatch) return null;

  const rawAmountStr = (amountMatch[1] || amountMatch[2] || '').replace(/,/g, '');
  const amount = parseFloat(rawAmountStr);
  if (isNaN(amount) || amount <= 0 || amount > 100_000_000) return null;

  let type: ParsedTransactionResult['type'] = 'DEBIT';
  if (/\b(?:executed\s+buy|bought|credited\s+shares|units\s+allotted|sip\s+(?:of|debited|processed)|mutual\s+fund\s+purchase)\b/i.test(clean)) {
    type = 'INVESTMENT_BUY';
  } else if (/\b(?:executed\s+sell|sold|debited\s+shares|redeemed)\b/i.test(clean)) {
    type = 'INVESTMENT_SELL';
  } else if (/\b(?:credited|received|deposited|refund|cashback|salary|dividend)\b/i.test(clean) && !/\b(?:debited|spent|paid|withdrawn)\b/i.test(clean)) {
    type = 'CREDIT';
  }

  let merchant = 'Unknown Merchant';
  let confidence = 78;

  const merchantRegex =
    /(?:to|at|towards|info|vpa|paid\s+to|spent\s+on|from)\s+([A-Za-z0-9\s@._&'/-]{2,36}?)(?:\s+on|\s+ref|\s+upi|\s+avl|\s+bal|\s+using|\s+via|\.|\n|$)/i;
  const merchantMatch = textWithoutBal.match(merchantRegex);

  if (/\batm\b/i.test(clean) && /\bwithdrawn\b/i.test(clean)) {
    merchant = 'ATM Cash Withdrawal';
    confidence += 12;
  } else if (/\bemi\b/i.test(clean) && !merchantMatch) {
    merchant = 'Loan / EMI Auto-Debit';
    confidence += 10;
  } else if (merchantMatch && merchantMatch[1]) {
    const rawMerchant = merchantMatch[1].trim();
    merchant = rawMerchant
      .replace(/^(?:vpa\s*[:\-]?\s*)/i, '')
      .replace(/\s+(?:on|via|using|card|ref).*$/i, '')
      .trim();
    confidence += 15;
  } else if (/swiggy/i.test(clean)) {
    merchant = 'Swiggy';
  } else if (/zomato/i.test(clean)) {
    merchant = 'Zomato';
  } else if (/amazon/i.test(clean)) {
    merchant = 'Amazon India';
  } else if (/flipkart/i.test(clean)) {
    merchant = 'Flipkart';
  } else if (/uber/i.test(clean)) {
    merchant = 'Uber';
  } else if (/zerodha|kite/i.test(clean)) {
    merchant = 'Zerodha Broking';
  }

  let paymentMethod: PaymentMethod = 'UPI';
  if (/credit\s*card|ending\s*(?:with\s*)?\d{4}|card\s*xx\d{2}/i.test(clean)) {
    paymentMethod = 'CREDIT_CARD';
  } else if (/debit\s*card|atm/i.test(clean)) {
    paymentMethod = 'DEBIT_CARD';
  } else if (/netbanking|neft|rtgs|imps|nach|ecs/i.test(clean)) {
    paymentMethod = 'NET_BANKING';
  } else if (/upi|gpay|phonepe|paytm|bhim/i.test(clean)) {
    paymentMethod = 'UPI';
  }

  let accountRef: string | undefined;
  const accMatch = clean.match(/(?:a\/c|acct|card|account)\s*(?:no\.?)?\s*([x*]+\d{2,4}|\d{4})/i);
  if (accMatch) {
    accountRef = `A/c ${accMatch[1]}`;
  }

  const classified = classifyTransactionSync(
    clean,
    merchant !== 'Unknown Merchant' ? merchant : undefined
  );
  let category: ExpenseCategory = classified.category;
  if (/\b(?:emi|loan\s+installment|nach)\b/i.test(clean)) {
    category = 'EMI_LOANS';
  } else if (category === 'OTHER_EXPENSE') {
    const merchantLower = merchant.toLowerCase();
    for (const [kw, cat] of Object.entries(CATEGORY_MAP)) {
      if (merchantLower.includes(kw) || clean.toLowerCase().includes(kw)) {
        category = cat;
        break;
      }
    }
  }
  confidence = Math.min(Math.round((confidence + classified.confidence) / 2), 99);

  const date = extractSmsDate(clean);
  const referenceId = extractSmsRefId(clean);

  return {
    id: `sms-${date}-${amount}-${Math.random().toString(36).substring(2, 7)}`,
    rawText: clean,
    amount,
    type,
    merchant: merchant.length > 32 ? merchant.substring(0, 32) : merchant,
    category,
    paymentMethod,
    accountRef,
    referenceId,
    date,
    confidence,
    isSelfTransfer: classified.isSelfTransfer,
    isInvestment: classified.isInvestment || type === 'INVESTMENT_BUY' || type === 'INVESTMENT_SELL',
  };
}

/**
 * Batch parses multiple SMS logs (supports blank-line separated, sender-prefixed, or single-line SMS dumps)
 */
export function parseBatchSmsLogs(rawBatchText: string): ParsedTransactionResult[] {
  const initialChunks = rawBatchText
    .split(/\n\s*\n|(?=[A-Z]{2}-[A-Z0-9]+:)/)
    .map((c) => c.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  for (const block of initialChunks) {
    const lines = block.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const smsLikeCount = lines.filter(
      (l) => l.length >= 20 && (/(?:₹|rs\.?|inr)\s*[\d,]/i.test(l) || TXN_ACTION_VERB_REGEX.test(l))
    ).length;
    if (lines.length > 1 && smsLikeCount >= 2) {
      chunks.push(...lines);
    } else {
      chunks.push(block);
    }
  }

  const results: ParsedTransactionResult[] = [];
  for (const chunk of chunks) {
    const parsed = parseFinancialSms(chunk);
    if (parsed) {
      results.push(parsed);
    }
  }

  return results;
}

/**
 * Presets of real-world Indian bank SMS samples for instant test & demo
 */
export const SAMPLE_INDIAN_BANK_SMS: {
  title: string;
  bank: string;
  sms: string;
}[] = [
  {
    title: 'HDFC UPI Payment (Swiggy)',
    bank: 'HDFC Bank',
    sms: 'Sent Rs.485.00 from HDFC Bank A/c **1234 to SWIGGY on 29-OCT-24 via UPI Ref 4291823901. Bal: Rs.42,150.00.',
  },
  {
    title: 'SBI Credit Card (Reliance Digital)',
    bank: 'SBI Card',
    sms: 'Alert: Rs. 3,499.00 spent on your SBI Credit Card ending 8812 at RELIANCE DIGITAL on 28-Oct-24. Avl Lmt: Rs 1,45,000.',
  },
  {
    title: 'ICICI Bank UPI (Uber India)',
    bank: 'ICICI Bank',
    sms: 'Dear Customer, your A/c XX892 is debited for Rs 340.00 on 29-Oct-24 towards VPA uber.pay@axisbank (UPI Ref no 4298192831).',
  },
  {
    title: 'Axis Bank Demat Inflow (Zerodha)',
    bank: 'Axis Bank',
    sms: 'Your A/c no. XX9901 is debited for Rs.10,000.00 on 27-OCT-2024 towards ZERODHA BROKING LTD via NetBanking Ref 9081293.',
  },
  {
    title: 'Airtel Broadband Bill Payment',
    bank: 'Kotak Bank',
    sms: 'Kotak Bank: Rs 1,179.00 debited from A/c XX4521 on 26-Oct-24 towards AIRTEL BROADBAND BILLPAY via Autopay.',
  },
  {
    title: 'Apollo Pharmacy Medical',
    bank: 'Paytm Payments Bank',
    sms: 'Paid Rs 720.00 to APOLLO PHARMACY using Paytm UPI from Bank A/c **3301 on 28 Oct 2024 at 07:15 PM.',
  },
];
