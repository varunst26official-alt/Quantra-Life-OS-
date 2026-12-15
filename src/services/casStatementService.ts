/**
 * Quantra Smart Ingestion Engine - Demat CAS (Consolidated Account Statement) Parser
 * Parses CDSL, NSDL, CAMS, and KFintech holding statements into Quantra Assets.
 */

import { Asset, AssetCategory } from '@/types/finance';
import { convertInrToUsd } from '@/utils/formatters';

export interface ParsedDematHolding {
  id: string;
  symbol: string;
  name: string;
  category: AssetCategory;
  isin?: string;
  folio?: string;
  quantity: number;
  averageBuyPrice: number; // in INR
  currentMarketPrice: number; // in INR
  currentValue: number; // in INR
  institution: string; // e.g. "CDSL - Zerodha", "CAMS - Parag Parikh"
  confidence: number;
}

export interface CasParseResult {
  investorName: string;
  panMasked: string;
  statementDate: string;
  holdings: ParsedDematHolding[];
  totalPortfolioValue: number; // in INR
}

/**
 * Parses raw text extracted from a CAS PDF / CSV export
 */
export function parseCasTextContent(textContent: string): CasParseResult {
  const statementDate = new Date().toISOString().split('T')[0];
  // Reject binary / garbled streams (e.g. raw PDF bytes misread as text)
  const sample = textContent.slice(0, 4000);
  const replacementCount = (sample.match(/\uFFFD/g) || []).length;
  if (sample.includes('\u0000') || replacementCount > 8 || /^%PDF-/i.test(sample.trim())) {
    return {
      investorName: 'Verified Investor',
      panMasked: 'ABCDE****F',
      statementDate,
      holdings: [],
      totalPortfolioValue: 0,
    };
  }

  const lines = textContent.split('\n').map((l) => l.trim()).filter(Boolean);
  const holdings: ParsedDematHolding[] = [];

  // Metadata extractors
  let investorName = 'Verified Investor';
  let panMasked = 'ABCDE****F';

  for (const line of lines) {
    if (/investor\s*name/i.test(line)) {
      const match = line.match(/name\s*[:\-]\s*(.+)$/i);
      if (match) investorName = match[1].trim();
    }
    if (/pan\s*[:\-]/i.test(line)) {
      const match = line.match(/pan\s*[:\-]\s*([A-Z0-9*]+)/i);
      if (match) panMasked = match[1].trim();
    }
  }

  // Track active depository / registrar from section headers
  let activeInstitution = '';

  const cleanNum = (raw: string | undefined): number => {
    if (!raw) return NaN;
    const cleaned = raw.replace(/[₹,\s]/g, '');
    return parseFloat(cleaned);
  };

  const seenKeys = new Set<string>();

  // Parse single-line delimited rows AND multi-line CAMS / KFintech / NSDL / CDSL blocks
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    if (/zerodha/i.test(line)) activeInstitution = 'CDSL - Zerodha';
    else if (/groww/i.test(line)) activeInstitution = 'CDSL - Groww';
    else if (/icici\s*direct/i.test(line)) activeInstitution = 'NSDL - ICICI Direct';
    else if (/kfintech/i.test(line)) activeInstitution = 'KFintech Direct';
    else if (/cams/i.test(line)) activeInstitution = 'CAMS Direct';
    else if (/nsdl/i.test(line)) activeInstitution = 'NSDL Demat';
    else if (/cdsl/i.test(line)) activeInstitution = 'CDSL Demat';

    // Pattern 1: Single-line delimited row e.g. "RELIANCE | Reliance Industries Ltd | INE002A01018 | 25 | 2450.00 | 2920.00"
    if (line.includes('|') || (line.includes(',') && /IN[A-Z0-9]{10}/i.test(line))) {
      const parts = line.split(/[|,]/).map((p) => p.trim());
      if (parts.length >= 3) {
        const symbolOrName = parts[0];
        if (!/[A-Za-z]{2,}/.test(symbolOrName) || /[\uFFFD\u0000-\u001F]/.test(symbolOrName)) {
          continue;
        }
        const isinMatch = parts.find((p) => /^IN[A-Z0-9]{10}$/i.test(p));
        const isinOrDesc = isinMatch || parts[1] || '';

        // Find numeric columns (skipping ISIN / pure date tokens)
        const numericParts = parts
          .slice(1)
          .filter((p) => !/^IN[A-Z0-9]{10}$/i.test(p))
          .map((p) => cleanNum(p))
          .filter((n) => !isNaN(n) && n > 0);

        if (numericParts.length >= 2) {
          const qty = numericParts[0];
          const buyPrice = numericParts[1];
          // Never fabricate a +15% return when market price is missing; use actual cost basis
          const currentPrice = numericParts[2] || buyPrice;

          const isMf =
            /^INF/i.test(isinMatch || '') ||
            /fund|direct|growth|elss|nifty|flexi|cap/i.test(symbolOrName) ||
            /fund|direct|growth/i.test(isinOrDesc);
          const category: AssetCategory = isMf ? 'MUTUAL_FUNDS' : 'EQUITY';
          const dedupKey = `${(isinMatch || symbolOrName).toUpperCase()}_${qty.toFixed(4)}`;

          if (!seenKeys.has(dedupKey)) {
            seenKeys.add(dedupKey);
            holdings.push({
              id: `demat-${Date.now()}-${i}-${Math.random().toString(36).substring(2, 7)}`,
              symbol: symbolOrName.replace(/\s+/g, '_').toUpperCase().substring(0, 15),
              name: parts[1] && parts[1] !== isinMatch ? parts[1] : isinOrDesc || symbolOrName,
              category,
              isin: isinMatch?.toUpperCase(),
              quantity: qty,
              averageBuyPrice: buyPrice,
              currentMarketPrice: currentPrice,
              currentValue: Number((qty * currentPrice).toFixed(2)),
              institution: activeInstitution || (isMf ? 'CAMS Direct' : 'CDSL Demat'),
              confidence: numericParts[2] ? 97 : 92,
            });
            continue;
          }
        }
      }
    }

    // Pattern 2: Multi-line CAMS / KFintech / NSDL / CDSL block anchored by ISIN
    const blockIsinMatch = line.match(/\b(IN[EF][A-Z0-9]{9})\b/i);
    if (blockIsinMatch) {
      const isin = blockIsinMatch[1].toUpperCase();
      const isMf = isin.startsWith('INF');
      const windowLines = lines.slice(Math.max(0, i - 2), Math.min(lines.length, i + 7));
      const windowText = windowLines.join('\n');

      const folioMatch = windowText.match(/Folio\s*(?:No\.?|#)?\s*[:\-]?\s*([A-Z0-9\/\-]+)/i);
      const unitsMatch = windowText.match(/(?:Closing\s*Unit\s*Balance|Unit\s*Balance|Units|Balance|Qty|Quantity)\s*[:\-]?\s*([\d,]+(?:\.\d+)?)/i);
      const navMatch = windowText.match(/(?:NAV(?:\s*on\s*[\d\-\/A-Za-z]+)?|Market\s*Price|Current\s*Price)\s*[:\-]?\s*(?:INR|Rs\.?|₹)?\s*([\d,]+(?:\.\d+)?)/i);
      const costMatch = windowText.match(/(?:Cost\s*Value|Total\s*Cost|Purchase\s*Value|Avg\.?\s*Cost)\s*[:\-]?\s*(?:INR|Rs\.?|₹)?\s*([\d,]+(?:\.\d+)?)/i);
      const valMatch = windowText.match(/(?:Market\s*Value|Valuation|Current\s*Value)\s*[:\-]?\s*(?:INR|Rs\.?|₹)?\s*([\d,]+(?:\.\d+)?)/i);

      const qty = cleanNum(unitsMatch?.[1]);
      if (!isNaN(qty) && qty > 0) {
        const nav = cleanNum(navMatch?.[1]);
        const marketVal = cleanNum(valMatch?.[1]);
        const costVal = cleanNum(costMatch?.[1]);

        const currentPrice = !isNaN(nav) && nav > 0
          ? nav
          : !isNaN(marketVal) && marketVal > 0
            ? Number((marketVal / qty).toFixed(4))
            : !isNaN(costVal) && costVal > 0
              ? Number((costVal / qty).toFixed(4))
              : 0;

        if (currentPrice > 0) {
          const buyPrice = !isNaN(costVal) && costVal > 0
            ? Number((costVal / qty).toFixed(4))
            : currentPrice;

          const rawNameLine = line.replace(blockIsinMatch[0], '').replace(/ISIN\s*[:\-]?/i, '').trim()
            || (i > 0 ? lines[i - 1].replace(/Folio\s*No\.?\s*[:\-]?\s*[A-Z0-9\/\-]+/i, '').trim() : '')
            || isin;
          const cleanName = rawNameLine.replace(/^[|\-:\s]+|[|\-:\s]+$/g, '').substring(0, 80) || isin;
          const symbol = cleanName
            .split(/\s+/)
            .slice(0, 3)
            .join('_')
            .replace(/[^A-Za-z0-9_]/g, '')
            .toUpperCase()
            .substring(0, 15) || isin;

          const dedupKey = `${isin}_${qty.toFixed(4)}`;
          if (!seenKeys.has(dedupKey)) {
            seenKeys.add(dedupKey);
            holdings.push({
              id: `demat-${Date.now()}-${i}-${Math.random().toString(36).substring(2, 7)}`,
              symbol,
              name: cleanName,
              category: isMf ? 'MUTUAL_FUNDS' : 'EQUITY',
              isin,
              folio: folioMatch?.[1],
              quantity: qty,
              averageBuyPrice: buyPrice,
              currentMarketPrice: currentPrice,
              currentValue: !isNaN(marketVal) && marketVal > 0 ? marketVal : Number((qty * currentPrice).toFixed(2)),
              institution: activeInstitution || (isMf ? 'CAMS / KFintech CAS' : 'NSDL / CDSL Demat'),
              confidence: 95,
            });
          }
        }
      }
    }
  }

  // If parsed list is empty (e.g. user pasted raw block), load fallback or sample
  const totalPortfolioValue = holdings.reduce((sum, h) => sum + h.currentValue, 0);

  return {
    investorName,
    panMasked,
    statementDate,
    holdings,
    totalPortfolioValue,
  };
}

/**
 * Convert parsed Demat holdings into Quantra `Asset` schema
 * Note: Converts INR to base USD anchor ($1 = 84.5 INR) for Quantra's multi-currency engine
 */
export function convertHoldingsToQuantraAssets(holdings: ParsedDematHolding[]): Asset[] {
  return holdings.map((h) => ({
    id: `asset-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    symbol: h.symbol,
    name: h.name,
    category: h.category,
    quantity: h.quantity,
    averageBuyPrice: convertInrToUsd(h.averageBuyPrice),
    currentMarketPrice: convertInrToUsd(h.currentMarketPrice),
    currency: 'INR',
    institution: h.institution,
    lastUpdated: new Date().toISOString().split('T')[0],
  }));
}

/**
 * Realistic Indian Demat Portfolio Sample for Instant Simulation
 */
export const SAMPLE_CAS_DEMAT_PORTFOLIO: ParsedDematHolding[] = [
  {
    id: 'sample-cas-1',
    symbol: 'RELIANCE',
    name: 'Reliance Industries Limited (Equity)',
    category: 'EQUITY',
    isin: 'INE002A01018',
    quantity: 35,
    averageBuyPrice: 2420.0,
    currentMarketPrice: 2950.0,
    currentValue: 103250.0,
    institution: 'CDSL - Zerodha Kite',
    confidence: 99,
  },
  {
    id: 'sample-cas-2',
    symbol: 'TCS',
    name: 'Tata Consultancy Services Ltd',
    category: 'EQUITY',
    isin: 'INE467B01029',
    quantity: 20,
    averageBuyPrice: 3510.0,
    currentMarketPrice: 4120.0,
    currentValue: 82400.0,
    institution: 'CDSL - Zerodha Kite',
    confidence: 99,
  },
  {
    id: 'sample-cas-3',
    symbol: 'HDFCBANK',
    name: 'HDFC Bank Ltd (Banking & Fin)',
    category: 'EQUITY',
    isin: 'INE040A01034',
    quantity: 60,
    averageBuyPrice: 1510.0,
    currentMarketPrice: 1680.0,
    currentValue: 100800.0,
    institution: 'CDSL - Groww',
    confidence: 98,
  },
  {
    id: 'sample-cas-4',
    symbol: 'PPFAS_FLEXI',
    name: 'Parag Parikh Flexi Cap Fund - Direct Plan (Growth)',
    category: 'MUTUAL_FUNDS',
    folio: '10982739/21',
    quantity: 1250.45,
    averageBuyPrice: 58.2,
    currentMarketPrice: 79.4,
    currentValue: 99285.73,
    institution: 'CAMS Direct',
    confidence: 97,
  },
  {
    id: 'sample-cas-5',
    symbol: 'UTI_NIFTY50',
    name: 'UTI Nifty 50 Index Fund - Direct Growth',
    category: 'MUTUAL_FUNDS',
    folio: '88129031/09',
    quantity: 580.2,
    averageBuyPrice: 110.5,
    currentMarketPrice: 148.6,
    currentValue: 86217.72,
    institution: 'KFintech Direct',
    confidence: 98,
  },
];
