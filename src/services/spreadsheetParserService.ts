/**
 * Quantra Spreadsheet & Tabular Statement Parser
 * Uses SheetJS (`xlsx`) to parse .xlsx, .xls (BIFF8 & HTML-table exports), and tabular sheets
 * 100% on-device with zero external API calls.
 */

import * as XLSX from 'xlsx';
import { ParsedTransactionResult } from './smsParserService';
import { parseBankStatementCsv, parseBankStatementCsvWithMapping, ColumnMapping } from './bankStatementService';
import { isGooglePayStatement, parseGooglePayStatement } from './gpayStatementService';
import { parseCasTextContent, ParsedDematHolding } from './casStatementService';

export interface SpreadsheetParseResult {
  kind: 'transactions' | 'demat' | 'needs_mapping' | 'empty';
  transactions: ParsedTransactionResult[];
  holdings: ParsedDematHolding[];
  csvText: string;
  previewRows: string[][];
  sheetNames: string[];
  summaryNote?: string;
}

function formatIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function worksheetToNormalizedCsv(sheet: XLSX.WorkSheet): { csvText: string; rows: string[][] } {
  const rawRows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    raw: true,
    defval: '',
  });

  const normalizedRows: string[][] = rawRows
    .map((row) =>
      (Array.isArray(row) ? row : []).map((cell) => {
        if (cell instanceof Date && !isNaN(cell.getTime())) {
          return formatIsoDate(cell);
        }
        return String(cell ?? '').trim();
      })
    )
    .filter((row) => row.some((cell) => cell.length > 0));

  const csvText = normalizedRows
    .map((row) =>
      row
        .map((cell) => {
          if (cell.includes(',') || cell.includes('"') || cell.includes('\n')) {
            return `"${cell.replace(/"/g, '""')}"`;
          }
          return cell;
        })
        .join(',')
    )
    .join('\n');

  return { csvText, rows: normalizedRows };
}

export function parseSpreadsheetBuffer(buffer: ArrayBuffer): SpreadsheetParseResult {
  const workbook = XLSX.read(buffer, {
    type: 'array',
    cellDates: true,
    raw: false,
  });

  const sheetNames = workbook.SheetNames || [];
  if (sheetNames.length === 0) {
    return { kind: 'empty', transactions: [], holdings: [], csvText: '', previewRows: [], sheetNames };
  }

  let bestPreviewRows: string[][] = [];
  let bestCsvText = '';

  for (const name of sheetNames) {
    const sheet = workbook.Sheets[name];
    if (!sheet) continue;

    const { csvText, rows } = worksheetToNormalizedCsv(sheet);
    if (rows.length === 0) continue;

    if (rows.length > bestPreviewRows.length) {
      bestPreviewRows = rows;
      bestCsvText = csvText;
    }

    if (isGooglePayStatement(csvText)) {
      const { transactions, summary } = parseGooglePayStatement(csvText);
      if (transactions.length > 0) {
        return {
          kind: 'transactions',
          transactions,
          holdings: [],
          csvText,
          previewRows: rows.slice(0, 12),
          sheetNames,
          summaryNote: `Google Pay sheet (Sent: ₹${summary.totalSent.toLocaleString('en-IN')})`,
        };
      }
    }

    const bankTxns = parseBankStatementCsv(csvText);
    if (bankTxns.length > 0) {
      return {
        kind: 'transactions',
        transactions: bankTxns.map((t) => ({ ...t, sourceApp: 'Excel Statement' })),
        holdings: [],
        csvText,
        previewRows: rows.slice(0, 12),
        sheetNames,
      };
    }

    const casResult = parseCasTextContent(csvText);
    if (casResult.holdings.length > 0) {
      return {
        kind: 'demat',
        transactions: [],
        holdings: casResult.holdings,
        csvText,
        previewRows: rows.slice(0, 12),
        sheetNames,
      };
    }
  }

  if (bestPreviewRows.length >= 2) {
    return {
      kind: 'needs_mapping',
      transactions: [],
      holdings: [],
      csvText: bestCsvText,
      previewRows: bestPreviewRows.slice(0, 12),
      sheetNames,
    };
  }

  return {
    kind: 'empty',
    transactions: [],
    holdings: [],
    csvText: bestCsvText,
    previewRows: bestPreviewRows,
    sheetNames,
  };
}

export function extractCsvPreviewRows(csvText: string, maxRows = 10): string[][] {
  const lines = csvText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(0, maxRows);
  const sample = lines.join('\n');
  const delimiter: ',' | '\t' | ';' = sample.includes('\t')
    ? '\t'
    : (sample.match(/;/g)?.length || 0) > (sample.match(/,/g)?.length || 0)
      ? ';'
      : ',';

  return lines.map((line) => {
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
  });
}

export { parseBankStatementCsvWithMapping };
export type { ColumnMapping };
