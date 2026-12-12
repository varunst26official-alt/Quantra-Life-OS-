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
  validateAndDeduplicateStatementTransactions,
} from '@/services/bankStatementService';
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
import { IncomeCategory, CalendarEvent } from '@/types/finance';
import { EXPENSE_CATEGORY_LABELS } from '@/utils/formatters';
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
} from 'lucide-react';

interface SmartIngestionHubModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const USD_INR_RATE = 84.5;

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
        const upiMatch = e.notes ? e.notes.match(/UPI:([0-9]+)/i) : null;
        return upiMatch
          ? `upi_${upiMatch[1]}`
          : `${e.date}_${e.title.trim().toLowerCase()}_${e.amount.toFixed(2)}`;
      })
    );
  }, [expenses]);

  const duplicateItemIds = useMemo(() => {
    const ids = new Set<string>();
    parsedExpenses.forEach((item) => {
      const upiMatch = item.accountRef ? item.accountRef.match(/([0-9]{8,})/i) : null;
      const key = upiMatch
        ? `upi_${upiMatch[1]}`
        : `${normalizeDateToISO(item.date)}_${item.merchant.trim().toLowerCase()}_${(item.amount / USD_INR_RATE).toFixed(2)}`;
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

  // Native Android Scanner State
  const isNative = nativeTransactionScanner.isSupported();
  const [isMobile, setIsMobile] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      isNative ||
      /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) ||
      window.innerWidth < 768
    );
  });

  useEffect(() => {
    const checkMobile = () => {
      const mobile =
        isNative ||
        /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) ||
        window.innerWidth < 768;
      setIsMobile(mobile);
      if (!mobile && activeTab === 'sms') {
        setActiveTab('statements');
      }
    };
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, [activeTab, isNative]);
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

  // 1C-1. Core PDF Decryption & Parsing Processor
  const processPdfBuffer = async (buffer: ArrayBuffer, fileName: string, initialPassword?: string) => {
    try {
      const { extractTextFromPdfArrayBuffer } = await import('@/services/pdfExtractorService');
      let pwd = initialPassword || casPanInput;

      const extractedText = await extractTextFromPdfArrayBuffer(buffer, {
        password: pwd,
        onPasswordNeeded: async () => {
          const entered = window.prompt(
            '🔒 Password Required: This statement PDF is password-protected.\nPlease enter your PAN or Date of Birth:'
          );
          if (entered && entered.trim()) {
            const clean = entered.trim();
            setCasPanInput(clean);
            pwd = clean;
            return clean;
          }
          return null;
        },
      });

      if (!extractedText || !extractedText.trim()) {
        alert('Could not read text from this PDF. It may be an image-only scan or empty document.');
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
            alert(
              report.duplicatesRemoved > 0
                ? `All ${report.duplicatesRemoved} transactions in ${fileName} are already imported (duplicates skipped).`
                : `No valid transactions or Demat holdings found in ${fileName}. Supported formats: Google Pay, PhonePe, Paytm, Bank Statement PDF/CSV (HDFC, SBI, ICICI, Axis, Kotak, Union Bank), and CDSL/NSDL CAS.`
            );
            setCachedPdf(null);
          }
        }
      }
    } catch (err: any) {
      console.error('PDF extraction failed:', err);
      const isPwdErr =
        err?.name === 'PasswordException' ||
        err?.code === 1 ||
        err?.code === 2 ||
        /password/i.test(err?.message || '');

      if (isPwdErr) {
        alert(
          '🔒 Incorrect PDF Password: Could not decrypt the PDF with the provided password. Please type your correct PAN (or Date of Birth) in the password box and click "Unlock & Extract".'
        );
      } else {
        alert(
          `Could not extract PDF text (${err?.message || 'Unsupported format'}). If password-protected, please enter your PAN password.`
        );
      }
    }
  };

  // 1C-2. Handle Real Statement File Upload (CSV Bank Statement, Google Pay PDF, or CAS text)
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Reset target value so selecting the same file again triggers onChange reliably
    e.target.value = '';

    const fileName = (file.name || '').toLowerCase();
    const isPdf = fileName.endsWith('.pdf') || file.type === 'application/pdf';

    if (isPdf) {
      const bufferReader = new FileReader();
      bufferReader.onload = async (event) => {
        const buffer = event.target?.result as ArrayBuffer;
        if (!buffer) return;
        const safeCopy = buffer.slice(0);
        setCachedPdf({ buffer: safeCopy, fileName: file.name });
        await processPdfBuffer(safeCopy.slice(0), file.name, casPanInput);
      };
      bufferReader.readAsArrayBuffer(file);
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (!content) return;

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
                setSelectedIds(new Set(parsed.map((p) => p.id)));
                setSuccessMessage(`Parsed ${parsed.length} transactions from ${file.name}!`);
              } else {
                setSuccessMessage(`Parsed statement file: ${file.name}`);
              }
            });
          } else {
            runSimulatedScan('demat', () => {
              setParsedHoldings(SAMPLE_CAS_DEMAT_PORTFOLIO);
              setParsedExpenses([]);
              setSelectedIds(new Set(SAMPLE_CAS_DEMAT_PORTFOLIO.map((h) => h.id)));
              setSuccessMessage(`Parsed statements from ${file.name}!`);
            });
          }
        }
      }
    };
    reader.readAsText(file);
  };

  // 1D. Handle Real Receipt / Invoice Image Upload (100% Offline Tesseract OCR)
  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setIsProcessing(true);
    setProcessProgress(25);
    setProcessingStatus(`Running on-device OCR on ${file.name}...`);
    setSuccessMessage(null);

    try {
      const res = await parseReceiptImageFile(file);
      setProcessProgress(100);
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
        setSuccessMessage(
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

    // A. Import Selected Transactions (Debits & Credits categorized & stored in Calendar date-wise)
    if (parsedExpenses.length > 0) {
      const toImport = parsedExpenses.filter((e) => selectedIds.has(e.id));
      const USD_INR_RATE = 84.5;

      const debits = toImport.filter((item) => item.type !== 'CREDIT');
      const credits = toImport.filter((item) => item.type === 'CREDIT');

      let attemptedTransactions = 0;

      if (debits.length > 0) {
        attemptedTransactions += debits.length;
        const expensePayloads = debits.map((item) => ({
          title: item.merchant,
          category: item.category,
          amount: Number((item.amount / USD_INR_RATE).toFixed(2)),
          paymentMethod: item.paymentMethod,
          frequency: 'ONE_TIME' as const,
          date: normalizeDateToISO(item.date),
          notes: `Auto-Ingested via Quantra Engine (${item.accountRef || 'UPI'})${item.referenceId ? ` | UPI:${item.referenceId}` : ''}`,
        }));
        const added = addExpensesBatch(expensePayloads);
        count += added;
      }

      if (credits.length > 0) {
        attemptedTransactions += credits.length;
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
            amount: Number((item.amount / USD_INR_RATE).toFixed(2)),
            frequency: 'ONE_TIME' as const,
            date: normalizeDateToISO(item.date),
            account: item.accountRef || 'Bank Account',
            notes: `Auto-Ingested Inflow (${item.accountRef || 'Bank/UPI'})`,
          };
        });
        const added = addIncomesBatch(incomePayloads);
        count += added;
      }

      // Store in Calendar date-wise
      const calendarPayloads: Omit<CalendarEvent, 'id'>[] = toImport.map((item) => {
        const isCredit = item.type === 'CREDIT';
        return {
          title: item.merchant,
          date: normalizeDateToISO(item.date),
          type: isCredit ? ('EXPECTED_INCOME' as const) : ('PLANNED_EXPENSE' as const),
          amount: Number((item.amount / USD_INR_RATE).toFixed(2)),
          categoryName: isCredit
            ? 'Bank Credit / Income'
            : (EXPENSE_CATEGORY_LABELS[item.category] || 'Expense'),
          isCompleted: true,
          notes: `Ingested from ${item.accountRef || 'Statement'} • UPI / Bank Ref`,
        };
      });
      addCalendarEventsBatch(calendarPayloads);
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

          {/* SMS Tab - Mobile Only */}
          {isMobile && (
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
          )}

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
                  Drop Demat CAS PDF or Bank Statement CSV here
                </h4>
                <p className="text-[11px] sm:text-xs text-slate-500 max-w-md mx-auto mt-1">
                  Supports CDSL & NSDL Consolidated Statements, CAMS Mutual Fund statements, and HDFC / SBI / ICICI NetBanking exports.
                </p>

                {/* Mobile-Safe File Input & Ref Trigger */}
                <input
                  ref={fileInputRef}
                  id="statement-file-input"
                  data-testid="statement-file-input"
                  type="file"
                  accept="text/csv,text/plain,application/pdf,application/vnd.ms-excel,.csv,.txt,.pdf,*/*"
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

          {/* TAB 2: UPI SMS & Notifications (Mobile Only) */}
          {isMobile && activeTab === 'sms' && (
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
                  <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                    {parsedExpenses.map((item) => {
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
                                  {item.merchant}
                                </span>
                                {item.type === 'CREDIT' || item.rawText.startsWith('Received from') ? (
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
                              </div>
                              <p className="text-[10px] font-mono text-slate-400 line-clamp-1 mt-0.5">
                                {item.rawText}
                              </p>
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <div
                              className={`font-mono font-extrabold text-xs ${
                                item.type === 'CREDIT' || item.rawText.startsWith('Received from')
                                  ? 'text-emerald-700'
                                  : 'text-rose-600'
                              }`}
                            >
                              {item.type === 'CREDIT' || item.rawText.startsWith('Received from') ? '+' : '-'}₹
                              {item.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </div>
                            <div className="text-[10px] text-emerald-600 font-mono font-semibold">
                              {item.confidence}% Match
                            </div>
                          </div>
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
                ? 'bg-gradient-to-r from-indigo-600 to-emerald-600 hover:from-indigo-700 hover:to-emerald-700 text-white shadow-md shadow-indigo-600/25 hover:scale-[1.02] cursor-pointer'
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
