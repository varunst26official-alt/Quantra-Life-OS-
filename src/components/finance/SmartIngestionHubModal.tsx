import React, { useState, useRef, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { QuantraLogo } from '@/components/ui/QuantraLogo';
import { useFinanceStore } from '@/stores/financeStore';
import { useAuthStore } from '@/stores/authStore';
import { usePreferencesStore } from '@/stores/preferencesStore';
import { saveUserScopedData } from '@/services/userStorage';
import {
  parseFinancialSms,
  parseBatchSmsLogs,
  ParsedTransactionResult,
  SAMPLE_INDIAN_BANK_SMS,
} from '@/services/smsParserService';
import {
  nativeTransactionScanner,
  RawDetectedAlert,
} from '@/services/nativeTransactionScanner';
import {
  SAMPLE_CAS_DEMAT_PORTFOLIO,
  convertHoldingsToQuantraAssets,
  parseCasTextContent,
  ParsedDematHolding,
} from '@/services/casStatementService';
import {
  parseBankStatementCsv,
  parseBankStatementPdfText,
  parseStructuredBankStatement,
  validateAndDeduplicateStatementTransactions,
} from '@/services/bankStatementService';
import {
  parseSpreadsheetBuffer,
  extractCsvPreviewRows,
  parseBankStatementCsvWithMapping,
  ColumnMapping,
} from '@/services/spreadsheetParserService';
import {
  SAMPLE_GPAY_TRANSACTIONS,
  SAMPLE_GPAY_SUMMARY,
} from '@/data/sampleGpayData';
import {
  parseGooglePayStatement,
  isGooglePayStatement,
  normalizeDateToISO,
} from '@/services/gpayStatementService';
import { parseReceiptImageFile } from '@/services/receiptOcrService';
import { IncomeCategory, CalendarEvent, ExpenseCategory } from '@/types/finance';
import { EXPENSE_CATEGORY_LABELS, convertInrToUsd } from '@/utils/formatters';
import { useModalDismiss } from '@/hooks/useModalDismiss';
import {
  X,
  UploadCloud,
  FileText,
  Smartphone,
  Camera,
  CheckCircle2,
  Sparkles,
  ShieldCheck,
  Zap,
  ArrowRight,
  RefreshCw,
  Lock,
  Unlock,
  Bell,
  AlertTriangle,
  Eye,
  EyeOff,
} from 'lucide-react';

interface SmartIngestionHubModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type IngestionTab = 'statements' | 'sms' | 'screenshot';

export const SmartIngestionHubModal: React.FC<SmartIngestionHubModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { overlayProps, contentProps } = useModalDismiss(isOpen, onClose, 'smart-ingest');
  const { addExpensesBatch, addIncomesBatch, addCalendarEventsBatch, addAsset, expenses } = useFinanceStore();

  const [activeTab, setActiveTab] = useState<IngestionTab>('statements');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  // Processing state & animations
  const [isProcessing, setIsProcessing] = useState(false);
  const [processProgress, setProcessProgress] = useState(0);
  const [processingStatus, setProcessingStatus] = useState('');

  // Parsed results
  const [parsedExpenses, setParsedExpenses] = useState<ParsedTransactionResult[]>([]);
  const [parsedHoldings, setParsedHoldings] = useState<ParsedDematHolding[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const existingExpenseKeys = useMemo(() => {
    return new Set(
      (expenses || []).map((e) => {
        const upiMatch = e.notes ? e.notes.match(/UPI:([A-Za-z0-9_-]+)/i) : null;
        return upiMatch
          ? `upi_${upiMatch[1].toUpperCase()}`
          : `${e.date}_${e.title.trim().toLowerCase()}_${e.amount.toFixed(2)}`;
      })
    );
  }, [expenses]);

  const duplicateItemIds = useMemo(() => {
    const ids = new Set<string>();
    parsedExpenses.forEach((item) => {
      const refId = item.referenceId?.trim();
      const key = refId
        ? `upi_${refId.toUpperCase()}`
        : `${normalizeDateToISO(item.date)}_${item.merchant.trim().toLowerCase()}_${convertInrToUsd(item.amount).toFixed(2)}`;
      if (existingExpenseKeys.has(key)) {
        ids.add(item.id);
      }
    });
    return ids;
  }, [parsedExpenses, existingExpenseKeys]);

  // Input states
  const [rawSmsInput, setRawSmsInput] = useState('');
  const [casPanInput, setCasPanInput] = useState('');
  const [cachedPdf, setCachedPdf] = useState<{ buffer: ArrayBuffer; fileName: string } | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [pdfPasswordPrompt, setPdfPasswordPrompt] = useState<{
    buffer: ArrayBuffer;
    fileName: string;
    reason?: string;
  } | null>(null);
  const [pdfPasswordInput, setPdfPasswordInput] = useState('');
  const [showPdfPassword, setShowPdfPassword] = useState(false);

  const [columnMapperState, setColumnMapperState] = useState<{
    fileName: string;
    csvText: string;
    previewRows: string[][];
    mapping: ColumnMapping;
  } | null>(null);

  const [ocrPreviewUrl, setOcrPreviewUrl] = useState<string | null>(null);
  const [ocrRawText, setOcrRawText] = useState<string | null>(null);
  const [showOcrRawText, setShowOcrRawText] = useState(false);
  const [editingRowId, setEditingRowId] = useState<string | null>(null);

  const updateParsedExpense = (id: string, patch: Partial<ParsedTransactionResult>) => {
    setParsedExpenses((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  };

  // Native Android Scanner State
  const isNative = nativeTransactionScanner.isSupported();
  const { autoDetectionEnabled, setAutoDetectionEnabled } = usePreferencesStore();
  const [notifAccessGranted, setNotifAccessGranted] = useState(false);
  const [smsPermGranted, setSmsPermGranted] = useState(false);
  const [pendingAlerts, setPendingAlerts] = useState<RawDetectedAlert[]>([]);

  const refreshNativeScannerState = async () => {
    if (!nativeTransactionScanner.isSupported()) return;
    try {
      const [notif, sms, pending] = await Promise.all([
        nativeTransactionScanner.isNotificationAccessGranted(),
        nativeTransactionScanner.checkSmsPermission(),
        nativeTransactionScanner.fetchPendingTransactions(),
      ]);
      setNotifAccessGranted(notif);
      setSmsPermGranted(sms);
      setPendingAlerts(pending.raw);
    } catch (e) {
      console.warn('Error refreshing native scanner state', e);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    refreshNativeScannerState();

    let subHandle: any = null;
    if (nativeTransactionScanner.isSupported()) {
      nativeTransactionScanner
        .listenForLiveTransactions((rawAlert, parsed) => {
          refreshNativeScannerState();
          if (parsed) {
            setParsedExpenses((prev) => [
              parsed,
              ...prev.filter((p) => p.id !== parsed.id),
            ]);
            setSelectedIds((prev) => new Set([...prev, parsed.id]));
            setSuccessMessage(
              `⚡ Auto-captured ${rawAlert.source}: ${parsed.merchant} (₹${parsed.amount})!`
            );
          }
        })
        .then((h) => {
          subHandle = h;
        });
    }

    return () => {
      if (subHandle && subHandle.remove) subHandle.remove();
    };
  }, [isOpen]);

  const handleImportPendingAlerts = async () => {
    const { raw, parsed } = await nativeTransactionScanner.fetchPendingTransactions();
    if (parsed.length > 0) {
      setParsedExpenses(parsed);
      setParsedHoldings([]);
      setSelectedIds(new Set(parsed.map((p) => p.id)));
      setSuccessMessage(`Extracted ${parsed.length} transactions from background alerts!`);
      await nativeTransactionScanner.clearPendingTransactions();
      setPendingAlerts([]);
    } else if (raw.length > 0) {
      setSuccessMessage(`Checked ${raw.length} alerts; none were parseable transactions.`);
      await nativeTransactionScanner.clearPendingTransactions();
      setPendingAlerts([]);
    }
  };

  const handleEnableNotificationAccess = async () => {
    await nativeTransactionScanner.openNotificationSettings();
    setTimeout(refreshNativeScannerState, 1500);
  };

  const handleGrantSmsPermission = async () => {
    const granted = await nativeTransactionScanner.requestSmsPermission();
    setSmsPermGranted(granted);
    if (granted) {
      refreshNativeScannerState();
    }
  };

  if (!isOpen) return null;

  // Toggle selection
  const toggleSelect = (id: string) => {
    const updated = new Set(selectedIds);
    if (updated.has(id)) {
      updated.delete(id);
    } else {
      updated.add(id);
    }
    setSelectedIds(updated);
  };

  const selectAll = (allIds: string[]) => {
    if (selectedIds.size === allIds.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(allIds));
    }
  };

  // Simulate High-Performance On-Device Parsing with Laser Scan effect
  const runSimulatedScan = (type: 'demat' | 'sms' | 'bank', callback: () => void) => {
    setIsProcessing(true);
    setProcessProgress(15);
    setProcessingStatus(`Decrypting & Initializing ${type.toUpperCase()} Parser Engine...`);

    const interval = setInterval(() => {
      setProcessProgress((prev) => {
        if (prev >= 90) {
          clearInterval(interval);
          setProcessingStatus('Calibrating Categories & Duplication Filters...');
          setTimeout(() => {
            setIsProcessing(false);
            setProcessProgress(100);
            callback();
          }, 450);
          return 95;
        }
        return prev + 25;
      });
    }, 180);
  };

  // 1. Handle Demat CAS Demo Ingestion
  const handleLoadSampleDematCas = () => {
    runSimulatedScan('demat', () => {
      setParsedHoldings(SAMPLE_CAS_DEMAT_PORTFOLIO);
      setParsedExpenses([]);
      setSelectedIds(new Set(SAMPLE_CAS_DEMAT_PORTFOLIO.map((h) => h.id)));
      setSuccessMessage('Successfully parsed CDSL & CAMS Demat statement!');
    });
  };

  // 1B. Handle Google Pay Demo Ingestion
  const handleLoadSampleGpay = () => {
    runSimulatedScan('bank', () => {
      setParsedExpenses(SAMPLE_GPAY_TRANSACTIONS);
      setParsedHoldings([]);
      setSelectedIds(new Set(SAMPLE_GPAY_TRANSACTIONS.map((t) => t.id)));
      setSuccessMessage(
        `🎉 Loaded Google Pay Statement: ${SAMPLE_GPAY_SUMMARY.totalTransactions} transactions across ${SAMPLE_GPAY_SUMMARY.period} (Sent: ₹${SAMPLE_GPAY_SUMMARY.totalSent.toLocaleString('en-IN')}, Received: ₹${SAMPLE_GPAY_SUMMARY.totalReceived.toLocaleString('en-IN')})!`
      );
    });
  };

  // 1C-1. Core PDF Decryption & Parsing Processor (with Scanned PDF OCR fallback)
  const processPdfBuffer = async (buffer: ArrayBuffer, fileName: string, initialPassword?: string) => {
    setErrorMessage(null);
    setSuccessMessage(null);
    setColumnMapperState(null);
    try {
      const { extractTextFromPdfArrayBuffer, extractTextFromScannedPdfWithOcr } = await import(
        '@/services/pdfExtractorService'
      );
      const pwd = initialPassword ?? casPanInput;

      let extractedText = '';
      try {
        extractedText = await extractTextFromPdfArrayBuffer(buffer, { password: pwd });
      } catch (err: any) {
        const isPwdErr =
          err?.name === 'PasswordException' ||
          err?.code === 1 ||
          err?.code === 2 ||
          /password/i.test(err?.message || '');
        if (isPwdErr) {
          setPdfPasswordInput(pwd || '');
          setPdfPasswordPrompt({
            buffer: buffer.slice(0),
            fileName,
            reason: pwd
              ? 'Incorrect password. Please enter your PAN or Date of Birth to unlock this PDF.'
              : 'This PDF is password-protected. Enter your PAN or Date of Birth to unlock it on-device.',
          });
          return;
        }
        throw err;
      }

      setPdfPasswordPrompt(null);

      if (!extractedText || extractedText.replace(/---PAGE---/g, '').trim().length < 30) {
        setIsProcessing(true);
        setProcessingStatus(`Scanned PDF detected — running offline OCR on ${fileName}...`);
        setProcessProgress(15);
        try {
          extractedText = await extractTextFromScannedPdfWithOcr(buffer, pwd, (page, total) => {
            setProcessingStatus(`Running offline OCR on ${fileName} (page ${page}/${total})...`);
            setProcessProgress(Math.min(95, Math.round((page / total) * 85) + 10));
          });
        } finally {
          setIsProcessing(false);
          setProcessProgress(0);
        }
      }

      if (!extractedText || !extractedText.trim()) {
        setErrorMessage(`Could not read text from "${fileName}". It may be a blank or corrupted PDF.`);
        return;
      }

      const financeState = useFinanceStore.getState();
      const existingTxns = [
        ...(financeState.expenses || []),
        ...(financeState.incomes || []),
      ];

      if (isGooglePayStatement(extractedText)) {
        runSimulatedScan('bank', () => {
          const { transactions, summary } = parseGooglePayStatement(extractedText);
          const report = validateAndDeduplicateStatementTransactions(
            transactions,
            existingTxns,
            'Google Pay UPI'
          );
          setParsedExpenses(report.validTransactions);
          setParsedHoldings([]);
          // Exclude self-transfers from default selection so internal transfers aren't double-counted as expenses
          setSelectedIds(
            new Set(
              report.validTransactions.filter((t) => !t.isSelfTransfer).map((t) => t.id)
            )
          );
          const extraParts: string[] = [];
          if (report.duplicatesRemoved > 0) {
            extraParts.push(`${report.duplicatesRemoved} duplicate(s) skipped`);
          }
          if (report.selfTransfersCount > 0) {
            extraParts.push(`${report.selfTransfersCount} self-transfer(s) deselected`);
          }
          if (summary.reconciliationMatchPct !== undefined) {
            extraParts.push(`${summary.reconciliationMatchPct}% reconciled`);
          }
          setSuccessMessage(
            `🎉 Parsed ${report.validTransactions.length} Google Pay UPI transactions (Sent: ₹${summary.totalSent.toLocaleString('en-IN')}, Received: ₹${summary.totalReceived.toLocaleString('en-IN')})${extraParts.length ? ` · ${extraParts.join(', ')}` : ''}!`
          );
          setCachedPdf(null);
        });
      } else {
        const casResult = parseCasTextContent(extractedText);
        if (casResult.holdings.length > 0) {
          runSimulatedScan('demat', () => {
            setParsedHoldings(casResult.holdings);
            setParsedExpenses([]);
            setSelectedIds(new Set(casResult.holdings.map((h) => h.id)));
            setSuccessMessage(
              `Parsed ${casResult.holdings.length} Demat holdings for ${casResult.investorName} (${casResult.panMasked})!`
            );
            setCachedPdf(null);
          });
        } else {
          // Attempt PhonePe / Paytm / Indian Bank Statement PDF parsing + CSV fallback
          const rawBankTxns = parseBankStatementPdfText(extractedText);
          const fallbackCsvTxns =
            rawBankTxns.length > 0 ? rawBankTxns : parseBankStatementCsv(extractedText);
          const report = validateAndDeduplicateStatementTransactions(
            fallbackCsvTxns,
            existingTxns,
            fileName
          );
          if (report.validTransactions.length > 0) {
            runSimulatedScan('bank', () => {
              setParsedExpenses(report.validTransactions);
              setParsedHoldings([]);
              setSelectedIds(
                new Set(
                  report.validTransactions.filter((t) => !t.isSelfTransfer).map((t) => t.id)
                )
              );
              const dupNote =
                report.duplicatesRemoved > 0
                  ? ` (${report.duplicatesRemoved} duplicate(s) skipped)`
                  : '';
              setSuccessMessage(
                `Parsed ${report.validTransactions.length} validated transactions from ${fileName}${dupNote}!`
              );
              setCachedPdf(null);
            });
          } else {
            setErrorMessage(
              report.duplicatesRemoved > 0
                ? `All ${report.duplicatesRemoved} transactions in "${fileName}" are already in your ledger (duplicates skipped).`
                : `No valid transactions or Demat holdings found in "${fileName}". Supported formats: Google Pay, PhonePe, Paytm, Bank Statement PDF/CSV/Excel, and CDSL/NSDL/CAMS CAS.`
            );
            setCachedPdf(null);
          }
        }
      }
    } catch (err: any) {
      console.error('PDF extraction failed:', err);
      setErrorMessage(
        `Could not extract PDF text (${err?.message || 'Unsupported format'}). If password-protected, enter your PAN/DOB password above.`
      );
    }
  };

  // 1C-2. Handle Real Statement File Upload (PDF, Excel .xlsx/.xls, OFX/QIF/JSON, CSV, GPay, or CAS)
  // Reads ArrayBuffer first (before resetting input) and sniffs magic bytes for Android WebView content:// URIs
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const inputEl = e.target;
    const file = inputEl.files?.[0];
    if (!file) return;

    setErrorMessage(null);
    setSuccessMessage(null);
    setColumnMapperState(null);
    setPdfPasswordPrompt(null);

    let buffer: ArrayBuffer;
    try {
      buffer = await file.arrayBuffer();
    } catch {
      buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
        const fr = new FileReader();
        fr.onload = () => resolve((fr.result as ArrayBuffer) || new ArrayBuffer(0));
        fr.onerror = () => reject(fr.error || new Error('File read failed'));
        fr.readAsArrayBuffer(file);
      });
    } finally {
      // Reset input only AFTER reading so Android WebView content:// URIs stay valid during read
      inputEl.value = '';
    }

    if (!buffer || buffer.byteLength === 0) {
      setErrorMessage(`Could not read "${file.name || 'selected file'}" (empty file buffer). Please re-select the file.`);
      return;
    }

    const headerBytes = new Uint8Array(buffer.slice(0, 8));
    const isPdfMagic =
      headerBytes.length >= 4 &&
      headerBytes[0] === 0x25 && // %
      headerBytes[1] === 0x50 && // P
      headerBytes[2] === 0x44 && // D
      headerBytes[3] === 0x46;   // F
    const isZipMagic =
      headerBytes.length >= 4 &&
      headerBytes[0] === 0x50 &&
      headerBytes[1] === 0x4b &&
      headerBytes[2] === 0x03 &&
      headerBytes[3] === 0x04;
    const isOle2Magic =
      headerBytes.length >= 4 &&
      headerBytes[0] === 0xd0 &&
      headerBytes[1] === 0xcf &&
      headerBytes[2] === 0x11 &&
      headerBytes[3] === 0xe0;

    const fileName = (file.name || '').toLowerCase();
    const isPdf = isPdfMagic || fileName.endsWith('.pdf') || file.type === 'application/pdf';
    const isExcel =
      !isPdf &&
      !fileName.endsWith('.csv') &&
      !fileName.endsWith('.txt') &&
      (isZipMagic ||
        isOle2Magic ||
        fileName.endsWith('.xlsx') ||
        fileName.endsWith('.xls') ||
        file.type.includes('spreadsheetml'));

    if (isPdf) {
      const safeCopy = buffer.slice(0);
      setCachedPdf({ buffer: safeCopy, fileName: file.name || 'statement.pdf' });
      await processPdfBuffer(safeCopy.slice(0), file.name || 'statement.pdf', casPanInput);
      return;
    }

    if (isExcel) {
      try {
        const result = parseSpreadsheetBuffer(buffer);
        const financeState = useFinanceStore.getState();
        const existingTxns = [
          ...(financeState.expenses || []),
          ...(financeState.incomes || []),
        ];

        if (result.kind === 'transactions' && result.transactions.length > 0) {
          const report = validateAndDeduplicateStatementTransactions(
            result.transactions,
            existingTxns,
            file.name
          );
          if (report.validTransactions.length > 0) {
            runSimulatedScan('bank', () => {
              setParsedExpenses(report.validTransactions);
              setParsedHoldings([]);
              setSelectedIds(
                new Set(report.validTransactions.filter((t) => !t.isSelfTransfer).map((t) => t.id))
              );
              const dupNote =
                report.duplicatesRemoved > 0
                  ? ` (${report.duplicatesRemoved} duplicate(s) skipped)`
                  : '';
              setSuccessMessage(
                `Parsed ${report.validTransactions.length} transactions from Excel "${file.name}"${dupNote}!`
              );
            });
          } else {
            setParsedExpenses([]);
            setParsedHoldings([]);
            setSelectedIds(new Set());
            setErrorMessage(
              report.duplicatesRemoved > 0
                ? `All ${report.duplicatesRemoved} transactions in "${file.name}" are already in your ledger (duplicates skipped).`
                : `No valid transactions found in Excel "${file.name}".`
            );
          }
        } else if (result.kind === 'demat' && result.holdings.length > 0) {
          runSimulatedScan('demat', () => {
            setParsedHoldings(result.holdings);
            setParsedExpenses([]);
            setSelectedIds(new Set(result.holdings.map((h) => h.id)));
            setSuccessMessage(`Parsed ${result.holdings.length} Demat holdings from "${file.name}"!`);
          });
        } else if (result.kind === 'needs_mapping' && result.previewRows.length >= 2) {
          setColumnMapperState({
            fileName: file.name,
            csvText: result.csvText,
            previewRows: result.previewRows,
            mapping: {
              headerRowIndex: 0,
              dateCol: 0,
              descCol: Math.min(1, (result.previewRows[0]?.length || 1) - 1),
              debitCol: Math.min(2, (result.previewRows[0]?.length || 1) - 1),
              creditCol: -1,
              amountCol: -1,
              typeCol: -1,
              refCol: -1,
            },
          });
          setErrorMessage(
            `Could not auto-detect headers in "${file.name}". Please map the columns below to import.`
          );
        } else {
          setErrorMessage(`No readable rows found in Excel file "${file.name}".`);
        }
      } catch (err: any) {
        setErrorMessage(`Failed to read Excel file "${file.name}": ${err?.message || 'Invalid workbook'}`);
      }
      return;
    }

    const content = new TextDecoder('utf-8').decode(buffer);
    if (!content) return;
    const sampleHead = content.slice(0, 4000);
    if (sampleHead.includes('\u0000') || (sampleHead.match(/\uFFFD/g) || []).length > 8) {
      setErrorMessage(
        `Unsupported binary file "${file.name}". Please upload a valid PDF, Excel (.xlsx/.xls), CSV, OFX/QIF, JSON, or TXT statement.`
      );
      return;
    }

    (() => {

      if (isGooglePayStatement(content)) {
        runSimulatedScan('bank', () => {
          const { transactions, summary } = parseGooglePayStatement(content);
          setParsedExpenses(transactions);
          setParsedHoldings([]);
          setSelectedIds(new Set(transactions.map((t) => t.id)));
          setSuccessMessage(
            `Parsed ${transactions.length} Google Pay transactions (Sent: ₹${summary.totalSent.toLocaleString('en-IN')})!`
          );
        });
      } else {
        const structuredTxns = parseStructuredBankStatement(content);
        if (structuredTxns.length > 0) {
          const financeState = useFinanceStore.getState();
          const existingTxns = [
            ...(financeState.expenses || []),
            ...(financeState.incomes || []),
          ];
          const report = validateAndDeduplicateStatementTransactions(
            structuredTxns,
            existingTxns,
            file.name
          );
          if (report.validTransactions.length > 0) {
            runSimulatedScan('bank', () => {
              setParsedExpenses(report.validTransactions);
              setParsedHoldings([]);
              setSelectedIds(
                new Set(report.validTransactions.filter((t) => !t.isSelfTransfer).map((t) => t.id))
              );
              const dupNote =
                report.duplicatesRemoved > 0
                  ? ` (${report.duplicatesRemoved} duplicate(s) skipped)`
                  : '';
              setSuccessMessage(
                `Parsed ${report.validTransactions.length} transactions from "${file.name}"${dupNote}!`
              );
            });
          } else {
            setErrorMessage(
              report.duplicatesRemoved > 0
                ? `All ${report.duplicatesRemoved} transactions in "${file.name}" are already in your ledger (duplicates skipped).`
                : `No valid transactions found in "${file.name}".`
            );
          }
          return;
        }
        const lower = content.toLowerCase();
        const isCas =
          lower.includes('consolidated account statement') ||
          lower.includes('central depository') ||
          lower.includes('national securities depository') ||
          lower.includes('cdsl') ||
          lower.includes('nsdl') ||
          lower.includes('=== equities') ||
          lower.includes('cams & kfintech');

        const isBankCsv =
          !isCas &&
          (lower.includes('withdrawal') ||
            /\bdeposit\b/i.test(content) ||
            lower.includes('narration') ||
            lower.includes('closing balance') ||
            lower.includes('txn date') ||
            lower.includes('chq/ref'));

        if (isCas) {
          const casResult = parseCasTextContent(content);
          runSimulatedScan('demat', () => {
            setParsedHoldings(casResult.holdings);
            setParsedExpenses([]);
            setSelectedIds(new Set(casResult.holdings.map((h) => h.id)));
            setSuccessMessage(
              `Parsed ${casResult.holdings.length} Demat holdings for ${casResult.investorName} (${casResult.panMasked})!`
            );
          });
        } else if (isBankCsv) {
          runSimulatedScan('bank', () => {
            const parsed = parseBankStatementCsv(content);
            if (parsed.length > 0) {
              setParsedExpenses(parsed);
              setParsedHoldings([]);
              setSelectedIds(new Set(parsed.map((p) => p.id)));
              setSuccessMessage(`Parsed ${parsed.length} transactions from ${file.name}!`);
            } else {
              setSuccessMessage(`Parsed statement file: ${file.name}`);
            }
          });
        } else {
          const casResult = parseCasTextContent(content);
          if (casResult.holdings.length > 0) {
            runSimulatedScan('demat', () => {
              setParsedHoldings(casResult.holdings);
              setParsedExpenses([]);
              setSelectedIds(new Set(casResult.holdings.map((h) => h.id)));
              setSuccessMessage(
                `Parsed ${casResult.holdings.length} Demat holdings for ${casResult.investorName} (${casResult.panMasked})!`
              );
            });
          } else if (
            fileName.endsWith('.csv') ||
            fileName.endsWith('.txt') ||
            file.type.includes('csv') ||
            file.type.includes('excel') ||
            lower.includes('debit') ||
            lower.includes('credit')
          ) {
            runSimulatedScan('bank', () => {
              const parsed = parseBankStatementCsv(content);
              if (parsed.length > 0) {
                setParsedExpenses(parsed);
                setParsedHoldings([]);
                setSelectedIds(new Set(parsed.filter((p) => !p.isSelfTransfer).map((p) => p.id)));
                setSuccessMessage(`Parsed ${parsed.length} transactions from ${file.name}!`);
              } else {
                const previewRows = extractCsvPreviewRows(content);
                if (previewRows.length >= 2) {
                  setColumnMapperState({
                    fileName: file.name,
                    csvText: content,
                    previewRows,
                    mapping: {
                      headerRowIndex: 0,
                      dateCol: 0,
                      descCol: Math.min(1, (previewRows[0]?.length || 1) - 1),
                      debitCol: Math.min(2, (previewRows[0]?.length || 1) - 1),
                      creditCol: -1,
                      amountCol: -1,
                      typeCol: -1,
                      refCol: -1,
                    },
                  });
                  setErrorMessage(
                    `Could not auto-detect columns in "${file.name}". Map the columns below to parse.`
                  );
                } else {
                  setErrorMessage(`No valid transactions found in "${file.name}".`);
                }
              }
            });
          } else {
            const previewRows = extractCsvPreviewRows(content);
            if (previewRows.length >= 2 && (fileName.endsWith('.csv') || fileName.endsWith('.txt') || content.includes(','))) {
              setColumnMapperState({
                fileName: file.name,
                csvText: content,
                previewRows,
                mapping: {
                  headerRowIndex: 0,
                  dateCol: 0,
                  descCol: Math.min(1, (previewRows[0]?.length || 1) - 1),
                  debitCol: Math.min(2, (previewRows[0]?.length || 1) - 1),
                  creditCol: -1,
                  amountCol: -1,
                  typeCol: -1,
                  refCol: -1,
                },
              });
              setErrorMessage(
                `Unrecognized statement layout in "${file.name}". Map columns below or upload a supported CSV, Excel, PDF, or GPay file.`
              );
            } else {
              setErrorMessage(
                `Could not recognize "${file.name}" as a bank statement, GPay export, or Demat CAS. Please upload a valid CSV, Excel (.xlsx/.xls), PDF, OFX/QIF, JSON, or TXT statement.`
              );
            }
          }
        }
      }
    })();
  };

  // 1D. Handle Real Receipt / Invoice Image Upload (100% Offline Tesseract OCR)
  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setErrorMessage(null);
    setSuccessMessage(null);
    setShowOcrRawText(false);
    const objectUrl = URL.createObjectURL(file);
    setOcrPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return objectUrl;
    });
    setOcrRawText(null);
    setIsProcessing(true);
    setProcessProgress(25);
    setProcessingStatus(`Running on-device OCR on ${file.name}...`);

    try {
      const res = await parseReceiptImageFile(file);
      setProcessProgress(100);
      setOcrRawText(res.rawText || null);
      if (res.ok && res.transaction) {
        setParsedExpenses([res.transaction]);
        setParsedHoldings([]);
        setSelectedIds(new Set([res.transaction.id]));
        setSuccessMessage(
          `Extracted ${res.transaction.merchant} (₹${res.transaction.amount.toFixed(2)}) from ${file.name}.`
        );
      } else {
        setParsedExpenses([]);
        setParsedHoldings([]);
        setSelectedIds(new Set());
        setErrorMessage(
          res.errorMessage || `Could not parse ${file.name}. This bill/receipt is not parsable.`
        );
      }
    } finally {
      setIsProcessing(false);
    }
  };

  // 2. Handle Indian SMS Sample Ingestion
  const handleLoadSampleSms = (sampleSms: string) => {
    setRawSmsInput(sampleSms);
    const parsed = parseFinancialSms(sampleSms);
    if (parsed) {
      setParsedExpenses([parsed]);
      setParsedHoldings([]);
      setSelectedIds(new Set([parsed.id]));
    }
  };

  const handleParseManualSmsBatch = () => {
    if (!rawSmsInput.trim()) return;
    runSimulatedScan('sms', () => {
      const results = parseBatchSmsLogs(rawSmsInput);
      if (results.length > 0) {
        setParsedExpenses(results);
        setParsedHoldings([]);
        setSelectedIds(new Set(results.map((r) => r.id)));
        setSuccessMessage(`Extracted ${results.length} transactions from SMS!`);
      } else {
        // Fallback single line
        const single = parseFinancialSms(rawSmsInput);
        if (single) {
          setParsedExpenses([single]);
          setParsedHoldings([]);
          setSelectedIds(new Set([single.id]));
        }
      }
    });
  };

  // 3. Confirm and Commit to Quantra Store & Calendar Date-wise
  const handleConfirmImport = () => {
    let count = 0;

    if (parsedExpenses.length > 0) {
      const selected = parsedExpenses.filter((e) => selectedIds.has(e.id));
      const toImport = selected.filter((item) => !item.isSelfTransfer);

      const investments = toImport.filter(
        (item) => item.type === 'INVESTMENT_BUY' || item.type === 'INVESTMENT_SELL' || item.isInvestment
      );
      const credits = toImport.filter(
        (item) => item.type === 'CREDIT' && !item.isInvestment
      );
      const debits = toImport.filter(
        (item) => item.type === 'DEBIT' && !item.isInvestment
      );

      if (debits.length > 0) {
        const expensePayloads = debits.map((item) => ({
          title: item.merchant,
          category: item.category,
          amount: convertInrToUsd(item.amount),
          paymentMethod: item.paymentMethod,
          frequency: 'ONE_TIME' as const,
          date: normalizeDateToISO(item.date),
          notes: `Auto-Ingested via Quantra Engine (${item.accountRef || 'UPI'})${item.referenceId ? ` | UPI:${item.referenceId}` : ''}`,
        }));
        const added = addExpensesBatch(expensePayloads);
        count += added;
      }

      if (credits.length > 0) {
        const incomePayloads = credits.map((item) => {
          let incomeCat: IncomeCategory = 'OTHER_INCOME';
          const lowerName = item.merchant.toLowerCase();
          if (/salary|payroll|wages/i.test(lowerName)) incomeCat = 'SALARY';
          else if (/freelance|consult|client/i.test(lowerName)) incomeCat = 'FREELANCE';
          else if (/rent|tenant/i.test(lowerName)) incomeCat = 'RENTAL';
          else if (/dividend|interest/i.test(lowerName)) incomeCat = 'DIVIDEND_INTEREST';
          else if (/razorpay|business|sales/i.test(lowerName)) incomeCat = 'BUSINESS';

          return {
            source: item.merchant,
            category: incomeCat,
            amount: convertInrToUsd(item.amount),
            frequency: 'ONE_TIME' as const,
            date: normalizeDateToISO(item.date),
            account: item.accountRef || 'Bank Account',
            notes: `Auto-Ingested Inflow (${item.accountRef || 'Bank/UPI'})${item.referenceId ? ` | UPI:${item.referenceId}` : ''}`,
          };
        });
        const added = addIncomesBatch(incomePayloads);
        count += added;
      }

      const calendarPayloads: Omit<CalendarEvent, 'id'>[] = toImport.map((item) => {
        const isCredit = item.type === 'CREDIT' && !item.isInvestment;
        const isInv = item.type === 'INVESTMENT_BUY' || item.type === 'INVESTMENT_SELL' || item.isInvestment;
        return {
          title: item.merchant,
          date: normalizeDateToISO(item.date),
          type: isInv
            ? ('PLANNED_INVESTMENT' as const)
            : isCredit
              ? ('EXPECTED_INCOME' as const)
              : ('PLANNED_EXPENSE' as const),
          amount: convertInrToUsd(item.amount),
          categoryName: isInv
            ? 'Investment / SIP'
            : isCredit
              ? 'Bank Credit / Income'
              : (EXPENSE_CATEGORY_LABELS[item.category] || 'Expense'),
          isCompleted: true,
          notes: `Ingested from ${item.accountRef || 'Statement'}${item.referenceId ? ` | UPI:${item.referenceId}` : ''}`,
        };
      });
      const calAdded = addCalendarEventsBatch(calendarPayloads);
      if (investments.length > 0 && debits.length === 0 && credits.length === 0) {
        count += calAdded;
      }
    }

    // B. Import Selected Demat Holdings
    if (parsedHoldings.length > 0) {
      const toImport = parsedHoldings.filter((h) => selectedIds.has(h.id));
      const convertedAssets = convertHoldingsToQuantraAssets(toImport);

      convertedAssets.forEach((asset) => {
        addAsset(asset);
        count++;
      });
    }

    const totalRequested = (parsedExpenses.length > 0 ? parsedExpenses.filter((e) => selectedIds.has(e.id)).length : 0) + (parsedHoldings.length > 0 ? parsedHoldings.filter((h) => selectedIds.has(h.id)).length : 0);
    const skipped = totalRequested - count;

    if (skipped > 0) {
      setSuccessMessage(`🎉 Imported ${count} new items (${skipped} existing duplicates safely skipped)`);
    } else {
      setSuccessMessage(`🎉 Successfully imported ${count} items into your Quantra portfolio!`);
    }
    try {
      saveUserScopedData(useAuthStore.getState().user);
    } catch (_) {}
    setTimeout(() => {
      onClose();
    }, 1200);
  };

  if (!isOpen) return null;

  return createPortal(
    <div
      {...overlayProps}
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center p-0 sm:p-5 bg-slate-900/60 backdrop-blur-md overflow-y-auto overscroll-contain cursor-pointer"
    >
      <motion.div
        {...contentProps}
        initial={{ opacity: 0, scale: 0.95, y: 24 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 24 }}
        transition={{ type: 'spring', damping: 25, stiffness: 320 }}
        className="w-full max-w-4xl bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200 flex flex-col h-[96dvh] sm:h-auto sm:min-h-[82vh] sm:max-h-[92vh] overflow-hidden"
      >
        {/* Drag Indicator */}
        <div className="w-12 h-1.5 bg-slate-300 rounded-full mx-auto shrink-0 my-2.5" />

        {/* Top Header */}
        <div className="px-4 sm:px-6 py-3.5 sm:py-5 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <QuantraLogo size="md" variant="horizontal" animated={false} />
            <div className="h-6 w-px bg-slate-200 hidden sm:block"></div>
            <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>100% On-Device & Zero-API</span>
            </div>
          </div>

          <button
            onClick={onClose}
            aria-label="Close"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-all cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation (All tabs visible without horizontal scroll) */}
        <div className="px-4 sm:px-6 pt-3 pb-2 border-b border-slate-100 grid grid-cols-3 sm:flex sm:flex-wrap items-center gap-1.5 sm:gap-2 bg-white">
          <button
            onClick={() => setActiveTab('statements')}
            className={`flex items-center gap-2 px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl font-heading font-bold text-xs sm:text-sm transition-all cursor-pointer shrink-0 ${
              activeTab === 'statements'
                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/20'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>Demat & Bank Statements</span>
          </button>

          {/* SMS Tab - Available on both Mobile and Desktop */}
          <button
            onClick={() => setActiveTab('sms')}
            className={`flex items-center gap-2 px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl font-heading font-bold text-xs sm:text-sm transition-all cursor-pointer shrink-0 ${
              activeTab === 'sms'
                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/20'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Smartphone className="w-4 h-4" />
            <span>UPI SMS & Notifications</span>
          </button>

          <button
            onClick={() => setActiveTab('screenshot')}
            className={`flex items-center gap-2 px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl font-heading font-bold text-xs sm:text-sm transition-all cursor-pointer shrink-0 ${
              activeTab === 'screenshot'
                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/20'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Camera className="w-4 h-4" />
            <span>Invoice / Screenshot OCR</span>
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-5 sm:space-y-6 flex-1">
          {/* TAB 1: Demat & Bank Statements */}
          {activeTab === 'statements' && (
            <div className="space-y-4 sm:space-y-5">
              <div className="p-4 sm:p-6 rounded-2xl border-2 border-dashed border-indigo-200 bg-indigo-50/40 hover:bg-indigo-50/70 hover:border-indigo-400 transition-all text-center relative group">
                <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-indigo-100 text-indigo-600 flex items-center justify-center mx-auto mb-2.5 sm:mb-3 shadow-xs">
                  <UploadCloud className="w-6 h-6 sm:w-7 sm:h-7" />
                </div>
                <h4 className="font-heading font-extrabold text-slate-900 text-sm sm:text-base">
                  Drop Demat CAS PDF, Bank Excel (.xlsx/.xls), or CSV here
                </h4>
                <p className="text-[11px] sm:text-xs text-slate-500 max-w-md mx-auto mt-1">
                  Supports CDSL, NSDL & CAMS statements, Google Pay / PhonePe PDFs, OFX/QIF/JSON, and HDFC / SBI / ICICI Excel (.xlsx/.xls) & CSV exports.
                </p>

                {/* Mobile-Safe File Input & Ref Trigger */}
                <input
                  ref={fileInputRef}
                  id="statement-file-input"
                  data-testid="statement-file-input"
                  type="file"
                  accept="text/csv,text/plain,application/pdf,application/json,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,.csv,.txt,.pdf,.xlsx,.xls,.json,.ofx,.qfx,.qif,*/*"
                  onChange={handleFileUpload}
                  className="sr-only"
                />

                {/* Controls - Mobile friendly wrap */}
                <div className="mt-4 flex flex-col sm:flex-row items-center justify-center gap-2.5 sm:gap-3 w-full">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-heading font-bold shadow-md shadow-indigo-600/20 transition-all cursor-pointer flex items-center justify-center gap-2 hover:scale-[1.02]"
                  >
                    <UploadCloud className="w-4 h-4" />
                    <span>Upload CSV / CAS File</span>
                  </button>

                  <div className="relative w-full sm:w-60">
                    <input
                      type="password"
                      placeholder="PDF Password (PAN / DOB)"
                      value={casPanInput}
                      onChange={(e) => setCasPanInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && cachedPdf) {
                          processPdfBuffer(cachedPdf.buffer, cachedPdf.fileName, casPanInput);
                        }
                      }}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-indigo-600 shadow-xs text-center sm:text-left pr-8"
                    />
                    <Lock className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-3 pointer-events-none" />
                  </div>

                  {cachedPdf && (
                    <button
                      type="button"
                      onClick={() => processPdfBuffer(cachedPdf.buffer, cachedPdf.fileName, casPanInput)}
                      className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-heading font-bold shadow-md shadow-emerald-600/20 transition-all cursor-pointer flex items-center justify-center gap-1.5 hover:scale-[1.02]"
                    >
                      <Unlock className="w-3.5 h-3.5" />
                      <span>Unlock & Extract</span>
                    </button>
                  )}
                </div>

                {cachedPdf && (
                  <div className="mt-2 text-center">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700 text-[11px] font-mono">
                      <span>📄 Selected: {cachedPdf.fileName}</span>
                    </span>
                  </div>
                )}

                {/* Subtle test / demo sample option without intrusive preloaded buttons */}
                <div className="mt-3 pt-3 border-t border-indigo-100/60 flex items-center justify-center gap-2 text-[11px] text-slate-400">
                  <span>Want to test with sample data?</span>
                  <button
                    data-testid="load-gpay-btn"
                    onClick={handleLoadSampleGpay}
                    className="text-indigo-600 hover:text-indigo-800 font-semibold hover:underline cursor-pointer"
                  >
                    Sample GPay CSV
                  </button>
                  <span>•</span>
                  <button
                    onClick={handleLoadSampleDematCas}
                    className="text-indigo-600 hover:text-indigo-800 font-semibold hover:underline cursor-pointer"
                  >
                    Sample Demat CAS
                  </button>
                </div>
              </div>

              {/* Informational feature pills */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold">
                    ₹
                  </div>
                  <div>
                    <div className="font-bold text-slate-800">All Indian Equities</div>
                    <div className="text-[11px] text-slate-500">Auto-matches Zerodha, Groww & Upstox</div>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-sky-100 text-sky-700 flex items-center justify-center font-bold">
                    MF
                  </div>
                  <div>
                    <div className="font-bold text-slate-800">Direct Mutual Funds</div>
                    <div className="text-[11px] text-slate-500">Folio units & NAV valuations</div>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold">
                    🔒
                  </div>
                  <div>
                    <div className="font-bold text-slate-800">100% Privacy</div>
                    <div className="text-[11px] text-slate-500">Processed locally inside SQLite WASM</div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: UPI SMS & Notifications */}
          {activeTab === 'sms' && (
            <div className="space-y-5">
              {/* Native Android Auto-Detection Control Center */}
              <div className="p-4 sm:p-5 rounded-3xl bg-linear-to-br from-indigo-50/90 via-white to-purple-50/70 border border-indigo-200 shadow-xs space-y-3.5">
                <div className="flex items-center justify-between border-b border-indigo-100 pb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs">
                      <Smartphone className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="font-heading font-bold text-slate-900 text-xs sm:text-sm">
                        Native On-Device Auto-Detection
                      </h4>
                      <p className="text-[11px] text-slate-500 font-sans">
                        {isNative
                          ? autoDetectionEnabled
                            ? 'Auto-detection is enabled — incoming UPI & bank SMS will be parsed automatically'
                            : 'Auto-detection is disabled — enable it below to parse incoming UPI & bank SMS automatically'
                          : 'Compiled Android APK feature (Simulate on Web)'}
                      </p>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-indigo-100 text-indigo-700 text-[10px] font-bold font-mono tracking-wider">
                    {isNative ? 'ANDROID APK' : 'WEB SIMULATION'}
                  </span>
                </div>

                {isNative ? (
                  <div className="space-y-3">
                    {/* Listener 1: Notification Listener */}
                    <div className="p-3 rounded-2xl bg-white border border-slate-200/80 flex items-center justify-between gap-3 shadow-2xs">
                      <div className="flex items-start gap-2.5">
                        <div className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center mt-0.5 shrink-0">
                          <Bell className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-xs text-slate-900">
                              UPI & Bank Notifications
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                                notifAccessGranted
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : 'bg-amber-50 text-amber-700 border border-amber-200'
                              }`}
                            >
                              {notifAccessGranted ? 'Active' : 'Permission Required'}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            Auto-captures alerts from Google Pay, PhonePe, Paytm, CRED & banking apps.
                          </p>
                        </div>
                      </div>

                      {!notifAccessGranted && (
                        <button
                          type="button"
                          onClick={handleEnableNotificationAccess}
                          className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shrink-0 transition-all cursor-pointer shadow-xs"
                        >
                          Enable Access
                        </button>
                      )}
                    </div>

                    {/* Listener 2: SMS Receiver */}
                    <div className="p-3 rounded-2xl bg-white border border-slate-200/80 flex items-center justify-between gap-3 shadow-2xs">
                      <div className="flex items-start gap-2.5">
                        <div className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center mt-0.5 shrink-0">
                          <FileText className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-xs text-slate-900">
                              Bank SMS Receiver
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                                smsPermGranted
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : 'bg-amber-50 text-amber-700 border border-amber-200'
                              }`}
                            >
                              {smsPermGranted ? 'Active' : 'Permission Required'}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            Intercepts incoming debited & credited SMS from Indian bank senders.
                          </p>
                        </div>
                      </div>

                      {!smsPermGranted && (
                        <button
                          type="button"
                          onClick={handleGrantSmsPermission}
                          className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shrink-0 transition-all cursor-pointer shadow-xs"
                        >
                          Grant Permission
                        </button>
                      )}
                    </div>

                    {/* Auto-Detection Toggle (APK only) */}
                    {isNative && (
                      <div className="p-3 rounded-2xl bg-white border border-slate-200/80 flex items-center justify-between gap-3 shadow-2xs">
                        <div className="flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                            <Zap className="w-4 h-4" />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-xs text-slate-900">
                                Auto-Detect Transactions
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                                  autoDetectionEnabled
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : 'bg-slate-100 text-slate-600 border border-slate-200'
                                }`}
                              >
                                {autoDetectionEnabled ? 'Enabled' : 'Disabled'}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              Automatically parse incoming UPI & bank SMS alerts.
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setAutoDetectionEnabled(!autoDetectionEnabled)}
                          className={`relative w-10 h-5 shrink-0 rounded-full border border-slate-300 transition-colors duration-200 cursor-pointer ${autoDetectionEnabled ? 'bg-emerald-500 border-emerald-500' : 'bg-slate-200 border-slate-300'}`}
                        >
                          <span
                            className={`block w-3 h-3 rounded-full bg-white shadow-sm transform transition-transform duration-200 ${
                              autoDetectionEnabled ? 'translate-x-5' : 'translate-x-1'
                            }`}
                          />
                        </button>
                      </div>
                    )}

                    {/* Pending buffer alert count — only shown when auto-detection is enabled */}
                    {isNative && autoDetectionEnabled && pendingAlerts.length > 0 && (
                      <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <Sparkles className="w-4 h-4 text-amber-600 shrink-0" />
                          <span className="text-xs font-bold text-amber-900">
                            {pendingAlerts.length} Background Transaction Alert(s) Waiting
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={handleImportPendingAlerts}
                          className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shrink-0 transition-all cursor-pointer"
                        >
                          Auto-Parse All
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-xs text-slate-600 space-y-1.5 font-sans leading-relaxed">
                    <p>
                      In the compiled Android APK, Quantra executes a background{' '}
                      <strong className="text-slate-900 font-mono text-[11px]">NotificationListenerService</strong>{' '}
                      and <strong className="text-slate-900 font-mono text-[11px]">SmsReceiver</strong> that detects incoming
                      UPI & bank debit alerts automatically with zero manual effort.
                    </p>
                    <p className="text-[11px] text-indigo-700 font-medium">
                      💡 Test the on-device regex parsing engine below by clicking a sample Indian bank alert or pasting any text.
                    </p>
                  </div>
                )}
              </div>

              {/* Sample SMS Quick Buttons */}
              <div>
                <span className="block text-xs font-mono font-semibold text-slate-500 mb-2">
                  CLICK TO TEST SAMPLE INDIAN BANK SMS:
                </span>
                <div className="flex flex-wrap gap-2">
                  {SAMPLE_INDIAN_BANK_SMS.map((item, idx) => (
                    <button
                      key={idx}
                      onClick={() => handleLoadSampleSms(item.sms)}
                      className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium border border-slate-200 transition-all cursor-pointer flex items-center gap-1.5"
                    >
                      <span className="w-2 h-2 rounded-full bg-indigo-600"></span>
                      <span>{item.title}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Paste Text Area */}
              <div>
                <label className="block text-xs font-mono font-medium text-slate-700 mb-1.5">
                  Paste Bank / UPI SMS Text
                </label>
                <textarea
                  rows={3}
                  value={rawSmsInput}
                  onChange={(e) => setRawSmsInput(e.target.value)}
                  placeholder="e.g. Sent Rs.450.00 from HDFC Bank A/c **1234 to SWIGGY on 29-OCT-24 via UPI Ref 4291823901..."
                  className="w-full px-4 py-3 rounded-2xl bg-slate-50 border border-slate-200 text-slate-900 text-xs font-mono focus:outline-none focus:border-indigo-600 focus:bg-white transition-all resize-none shadow-xs"
                />
                <div className="mt-2 flex justify-end">
                  <button
                    onClick={handleParseManualSmsBatch}
                    className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-heading font-bold text-xs shadow-sm transition-all cursor-pointer flex items-center gap-1.5"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    <span>Parse SMS Locally</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: Invoice / Screenshot OCR */}
          {activeTab === 'screenshot' && (
            <div className="space-y-4">
              <div className="p-6 sm:p-8 rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 text-center hover:border-indigo-400 transition-all">
                <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-slate-200/80 text-slate-600 flex items-center justify-center mx-auto mb-3">
                  <Camera className="w-6 h-6 sm:w-7 sm:h-7" />
                </div>
                <h4 className="font-heading font-extrabold text-slate-900 text-sm sm:text-base">
                  Drop Payment Screenshot or Paper Bill Photo
                </h4>
                <p className="text-[11px] sm:text-xs text-slate-500 max-w-md mx-auto mt-1">
                  Upload GPay green checkmark screens, Swiggy order summaries, or fuel receipts to auto-extract date, amount, and store details.
                </p>

                {/* Mobile-Safe Image File Input */}
                <input
                  ref={imageInputRef}
                  data-testid="receipt-image-input"
                  type="file"
                  accept="image/*,.png,.jpg,.jpeg,.webp"
                  onChange={handleImageUpload}
                  className="sr-only"
                />

                <div className="mt-4 flex flex-col sm:flex-row items-center justify-center gap-2.5 sm:gap-3 w-full">
                  <button
                    type="button"
                    data-testid="upload-receipt-btn"
                    onClick={() => imageInputRef.current?.click()}
                    className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-heading font-bold shadow-md shadow-indigo-600/20 transition-all cursor-pointer flex items-center justify-center gap-2 hover:scale-[1.02]"
                  >
                    <Camera className="w-4 h-4" />
                    <span>Upload Bill / Receipt Photo</span>
                  </button>

                  <button
                    type="button"
                    data-testid="test-sample-ocr-btn"
                    onClick={() =>
                      handleLoadSampleSms(
                        'Paid Rs 850.00 to FUEL PUMP IOCL BANGALORE on 28-OCT-2024 via PhonePe UPI.'
                      )
                    }
                    className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 font-heading font-bold text-xs shadow-xs transition-all cursor-pointer"
                  >
                    Test Sample Receipt OCR
                  </button>
                </div>
              </div>

              {(ocrPreviewUrl || ocrRawText) && (
                <div className="p-3.5 rounded-2xl border border-slate-200 bg-white flex flex-col sm:flex-row gap-3 items-start">
                  {ocrPreviewUrl && (
                    <img
                      src={ocrPreviewUrl}
                      alt="Uploaded receipt preview"
                      className="w-20 h-20 object-cover rounded-xl border border-slate-200 shrink-0"
                    />
                  )}
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-heading font-bold text-slate-800">
                        Receipt Preview & Extracted Text
                      </span>
                      {ocrRawText && (
                        <button
                          type="button"
                          onClick={() => setShowOcrRawText((v) => !v)}
                          className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer"
                        >
                          {showOcrRawText ? 'Hide Raw OCR' : 'View Raw OCR Text'}
                        </button>
                      )}
                    </div>
                    {showOcrRawText && ocrRawText && (
                      <pre className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[10px] font-mono text-slate-600 max-h-32 overflow-y-auto whitespace-pre-wrap">
                        {ocrRawText}
                      </pre>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Processing Laser-Scan Indicator */}
          {isProcessing && (
            <div className="p-5 rounded-2xl bg-indigo-950 text-white shadow-xl relative overflow-hidden">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <RefreshCw className="w-4 h-4 animate-spin text-cyan-400" />
                  <span className="font-heading font-bold text-xs text-cyan-300">
                    {processingStatus}
                  </span>
                </div>
                <span className="font-mono text-xs font-bold text-emerald-400">
                  {processProgress}%
                </span>
              </div>

              {/* Progress Bar */}
              <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                <motion.div
                  className="h-full bg-gradient-to-r from-indigo-500 via-cyan-400 to-emerald-400 rounded-full"
                  initial={{ width: '0%' }}
                  animate={{ width: `${processProgress}%` }}
                  transition={{ ease: 'easeOut', duration: 0.2 }}
                />
              </div>
            </div>
          )}

          {/* Error Banner */}
          {errorMessage && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              role="alert"
              className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-medium text-xs flex items-start justify-between gap-2 shadow-xs"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
              <button
                type="button"
                onClick={() => setErrorMessage(null)}
                aria-label="Dismiss error"
                className="text-rose-500 hover:text-rose-800 cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          )}

          {/* Inline PDF Password Prompt (Capacitor/WebView Safe) */}
          {pdfPasswordPrompt && (
            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 space-y-3">
              <div className="flex items-start gap-2.5">
                <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <h4 className="font-heading font-bold text-xs text-amber-900">
                    Password Required: {pdfPasswordPrompt.fileName}
                  </h4>
                  <p className="text-[11px] text-amber-800 mt-0.5">{pdfPasswordPrompt.reason}</p>
                </div>
              </div>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <div className="relative flex-1">
                  <input
                    type={showPdfPassword ? 'text' : 'password'}
                    value={pdfPasswordInput}
                    onChange={(e) => setPdfPasswordInput(e.target.value)}
                    placeholder="Enter PAN (e.g. ABCDE1234F) or DOB"
                    className="w-full px-3 py-2 pr-9 rounded-xl bg-white border border-amber-300 text-xs font-mono text-slate-900 focus:outline-none focus:border-indigo-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPdfPassword((v) => !v)}
                    aria-label={showPdfPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showPdfPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const target = pdfPasswordPrompt;
                      if (!target || !pdfPasswordInput.trim()) return;
                      const clean = pdfPasswordInput.trim();
                      setCasPanInput(clean);
                      await processPdfBuffer(target.buffer.slice(0), target.fileName, clean);
                    }}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-heading font-bold text-xs cursor-pointer flex items-center gap-1.5"
                  >
                    <Unlock className="w-3.5 h-3.5" />
                    <span>Unlock PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPdfPasswordPrompt(null)}
                    className="px-3 py-2 rounded-xl bg-white border border-amber-200 text-slate-600 text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Manual CSV / Excel Column Mapper Fallback */}
          {columnMapperState && (
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="font-heading font-bold text-xs text-slate-900">
                    Map Columns: {columnMapperState.fileName}
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Select which columns correspond to Date, Description, and Debit/Credit amounts.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setColumnMapperState(null)}
                  className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  Dismiss
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                {(
                  [
                    ['dateCol', 'Date Column'],
                    ['descCol', 'Narration / Merchant'],
                    ['debitCol', 'Debit / Withdrawal'],
                    ['creditCol', 'Credit / Deposit'],
                    ['amountCol', 'Single Amount (optional)'],
                    ['refCol', 'Ref / UTR (optional)'],
                  ] as const
                ).map(([field, label]) => {
                  const colCount = columnMapperState.previewRows[columnMapperState.mapping.headerRowIndex]?.length || columnMapperState.previewRows[0]?.length || 0;
                  const headerRow = columnMapperState.previewRows[columnMapperState.mapping.headerRowIndex] || columnMapperState.previewRows[0] || [];
                  return (
                    <label key={field} className="block space-y-1">
                      <span className="text-[10px] font-semibold text-slate-600">{label}</span>
                      <select
                        value={columnMapperState.mapping[field]}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setColumnMapperState((prev) =>
                            prev ? { ...prev, mapping: { ...prev.mapping, [field]: val } } : null
                          );
                        }}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs text-slate-800"
                      >
                        <option value={-1}>None</option>
                        {Array.from({ length: colCount }, (_, idx) => (
                          <option key={idx} value={idx}>
                            Col {idx + 1}: {(headerRow[idx] || '').slice(0, 24)}
                          </option>
                        ))}
                      </select>
                    </label>
                  );
                })}
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    const mapped = parseBankStatementCsvWithMapping(
                      columnMapperState.csvText,
                      columnMapperState.mapping
                    );
                    if (mapped.length > 0) {
                      setParsedExpenses(mapped);
                      setParsedHoldings([]);
                      setSelectedIds(new Set(mapped.filter((m) => !m.isSelfTransfer).map((m) => m.id)));
                      setErrorMessage(null);
                      setSuccessMessage(
                        `Parsed ${mapped.length} transactions using custom column mapping!`
                      );
                      setColumnMapperState(null);
                    } else {
                      setErrorMessage('No valid transaction rows matched those columns. Try adjusting Date or Amount columns.');
                    }
                  }}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-heading font-bold text-xs cursor-pointer"
                >
                  Apply Column Mapping
                </button>
              </div>
            </div>
          )}

          {/* Success Banner */}
          {successMessage && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 font-medium text-xs flex items-center justify-between shadow-xs"
            >
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{successMessage}</span>
              </div>
            </motion.div>
          )}

          {/* PARSED RESULTS: Review & Verify Section */}
          {(parsedHoldings.length > 0 || parsedExpenses.length > 0) && (
            <div className="space-y-4 pt-2 border-t border-slate-200">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-heading font-extrabold text-slate-900 text-sm flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-indigo-600" />
                    <span>Review & Verify Parsed Items</span>
                  </h4>
                  <p className="text-xs text-slate-500">
                    Verify items before committing to Quantra local storage.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {duplicateItemIds.size > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedIds((prev) => {
                          const next = new Set(prev);
                          duplicateItemIds.forEach((id: string) => next.delete(id));
                          return next;
                        });
                      }}
                      className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 transition-all cursor-pointer flex items-center gap-1"
                      title="Exclude transactions that already match existing records in your ledger"
                    >
                      Deselect Existing ({duplicateItemIds.size})
                    </button>
                  )}

                  <button
                    onClick={() =>
                      selectAll(
                        parsedHoldings.length > 0
                          ? parsedHoldings.map((h) => h.id)
                          : parsedExpenses.map((e) => e.id)
                      )
                    }
                    className="px-3 py-1 rounded-lg text-xs font-mono font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 transition-all cursor-pointer"
                  >
                    Toggle Select All ({selectedIds.size})
                  </button>
                </div>
              </div>

              {/* Table A: Demat Holdings View */}
              {parsedHoldings.length > 0 && (
                <div className="rounded-2xl border border-slate-200 overflow-hidden bg-white shadow-xs">
                  <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                    {parsedHoldings.map((item) => {
                      const isSelected = selectedIds.has(item.id);
                      return (
                        <div
                          key={item.id}
                          onClick={() => toggleSelect(item.id)}
                          className={`p-3.5 flex items-center justify-between gap-4 cursor-pointer transition-colors ${
                            isSelected ? 'bg-indigo-50/40' : 'hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => {}}
                              className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                            />
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-heading font-extrabold text-slate-900 text-xs">
                                  {item.symbol}
                                </span>
                                <span className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  {item.category}
                                </span>
                                {duplicateItemIds.has(item.id) && (
                                  <span className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-amber-50 text-amber-700 border border-amber-200">
                                    ALREADY IN LEDGER
                                  </span>
                                )}
                                <span className="text-[10px] text-slate-400 font-mono">
                                  {item.institution}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-500 line-clamp-1">{item.name}</p>
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <div className="font-mono font-extrabold text-xs text-slate-900">
                              ₹{item.currentValue.toLocaleString('en-IN')}
                            </div>
                            <div className="text-[10px] text-slate-400 font-mono">
                              {item.quantity} units @ ₹{item.currentMarketPrice}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Table B: Expenses View */}
              {parsedExpenses.length > 0 && (
                <div className="rounded-2xl border border-slate-200 overflow-hidden bg-white shadow-xs">
                  <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                    {parsedExpenses.map((item) => {
                      const isSelected = selectedIds.has(item.id);
                      const isEditing = editingRowId === item.id;
                      const isCredit = item.type === 'CREDIT' || item.rawText.startsWith('Received from');
                      return (
                        <div
                          key={item.id}
                          onClick={() => toggleSelect(item.id)}
                          className={`p-3.5 cursor-pointer transition-colors ${
                            isSelected ? 'bg-indigo-50/40' : 'hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-4">
                            <div className="flex items-center gap-3 min-w-0">
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => {}}
                                className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer shrink-0"
                              />
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-heading font-extrabold text-slate-900 text-xs">
                                    {item.merchant}
                                  </span>
                                  {item.isSelfTransfer ? (
                                    <span className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-slate-100 text-slate-700 border border-slate-200">
                                      TRANSFER
                                    </span>
                                  ) : item.isInvestment || item.type === 'INVESTMENT_BUY' || item.type === 'INVESTMENT_SELL' ? (
                                    <span className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-purple-50 text-purple-700 border border-purple-200">
                                      INVESTMENT
                                    </span>
                                  ) : isCredit ? (
                                    <span className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                      INCOME (CREDIT)
                                    </span>
                                  ) : (
                                    <span className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                                      {item.category}
                                    </span>
                                  )}
                                  {duplicateItemIds.has(item.id) && (
                                    <span className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-amber-50 text-amber-700 border border-amber-200">
                                      ALREADY IN LEDGER
                                    </span>
                                  )}
                                  <span className="text-[10px] text-slate-400 font-mono">
                                    {item.paymentMethod} • {item.accountRef || 'UPI'}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setEditingRowId(isEditing ? null : item.id);
                                    }}
                                    className="px-1.5 py-0.5 rounded text-[10px] font-semibold text-indigo-600 hover:bg-indigo-100 cursor-pointer"
                                  >
                                    {isEditing ? 'Done' : 'Edit'}
                                  </button>
                                </div>
                                <p className="text-[10px] font-mono text-slate-400 line-clamp-1 mt-0.5">
                                  {item.rawText}
                                </p>
                              </div>
                            </div>

                            <div className="text-right shrink-0">
                              <div
                                className={`font-mono font-extrabold text-xs ${
                                  item.isSelfTransfer
                                    ? 'text-slate-500'
                                    : isCredit
                                      ? 'text-emerald-700'
                                      : 'text-rose-600'
                                }`}
                              >
                                {isCredit ? '+' : '-'}₹
                                {item.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                              </div>
                              <div className="text-[10px] text-emerald-600 font-mono font-semibold">
                                {item.confidence}% Match
                              </div>
                            </div>
                          </div>

                          {isEditing && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="mt-2.5 pt-2.5 border-t border-slate-200/80 grid grid-cols-1 sm:grid-cols-4 gap-2"
                            >
                              <input
                                type="text"
                                value={item.merchant}
                                aria-label="Edit merchant"
                                onChange={(e) => updateParsedExpense(item.id, { merchant: e.target.value })}
                                className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-medium text-slate-900"
                              />
                              <select
                                value={item.category}
                                aria-label="Edit category"
                                onChange={(e) =>
                                  updateParsedExpense(item.id, { category: e.target.value as ExpenseCategory })
                                }
                                className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs text-slate-800"
                              >
                                {Object.entries(EXPENSE_CATEGORY_LABELS).map(([k, label]) => (
                                  <option key={k} value={k}>
                                    {label}
                                  </option>
                                ))}
                              </select>
                              <select
                                value={
                                  item.isSelfTransfer
                                    ? 'TRANSFER'
                                    : item.isInvestment || item.type === 'INVESTMENT_BUY'
                                      ? 'INVESTMENT_BUY'
                                      : item.type
                                }
                                aria-label="Edit transaction type"
                                onChange={(e) => {
                                  const v = e.target.value;
                                  if (v === 'TRANSFER') {
                                    updateParsedExpense(item.id, { isSelfTransfer: true, isInvestment: false });
                                  } else if (v === 'INVESTMENT_BUY') {
                                    updateParsedExpense(item.id, {
                                      type: 'INVESTMENT_BUY',
                                      isSelfTransfer: false,
                                      isInvestment: true,
                                    });
                                  } else {
                                    updateParsedExpense(item.id, {
                                      type: v as 'DEBIT' | 'CREDIT',
                                      isSelfTransfer: false,
                                      isInvestment: false,
                                    });
                                  }
                                }}
                                className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs text-slate-800"
                              >
                                <option value="DEBIT">Expense (Debit)</option>
                                <option value="CREDIT">Income (Credit)</option>
                                <option value="INVESTMENT_BUY">Investment / SIP</option>
                                <option value="TRANSFER">Self-Transfer (Skip)</option>
                              </select>
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                aria-label="Edit amount"
                                value={item.amount}
                                onChange={(e) => {
                                  const n = parseFloat(e.target.value);
                                  if (Number.isFinite(n) && n >= 0) {
                                    updateParsedExpense(item.id, { amount: n });
                                  }
                                }}
                                className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-mono text-slate-900"
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal Footer Controls */}
        <div className="px-4 sm:px-6 py-4 border-t border-slate-200 bg-slate-50/98 backdrop-blur-md flex items-center justify-between shrink-0 pb-safe-bottom shadow-lg">
          <button
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-200 transition-all cursor-pointer"
          >
            Cancel
          </button>

          <button
            disabled={selectedIds.size === 0}
            onClick={handleConfirmImport}
            className={`px-4 sm:px-6 py-2.5 rounded-xl font-heading font-bold text-xs transition-all flex items-center gap-2 ${
              selectedIds.size > 0
                ? 'bg-indigo-600 bg-gradient-to-r from-indigo-600 to-emerald-600 hover:from-indigo-700 hover:to-emerald-700 text-white shadow-md shadow-indigo-600/25 hover:scale-[1.02] cursor-pointer'
                : 'bg-slate-200 text-slate-400 cursor-not-allowed'
            }`}
          >
            <span className="truncate max-w-[210px] sm:max-w-none">Confirm & Import ({selectedIds.size} Selected)</span>
            <ArrowRight className="w-3.5 h-3.5 shrink-0" />
          </button>
        </div>
      </motion.div>
    </div>,
    document.body
  );
};
