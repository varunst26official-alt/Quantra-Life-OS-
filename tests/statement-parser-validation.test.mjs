import assert from 'node:assert/strict';
import {
  isGooglePayStatement,
  parseGooglePayStatement,
} from '../node_modules/.tmp-gpay-svc.mjs';
import {
  parseBankStatementCsv,
  parseBankStatementPdfText,
  validateAndDeduplicateStatementTransactions,
} from '../node_modules/.tmp-bank-svc.mjs';

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`PASS: ${name}`);
}

test('Google Pay PDF: parses Paid to, Received from, Self transfer, RuPay & reconciles', () => {
  const sample = `
    Transaction statement
    8610762557, mskumarst@gmail.com
    Transaction statement period
    01 June 2026 - 30 November 2026
    Sent
    ₹2,266
    Received
    ₹630
    01 Jun, 2026 | 06:38 PM | Paid to ROOST AND ROAST | ₹350
    UPI Transaction ID: 651806067235
    Paid by ICICI Bank 0781
    01 Jun, 2026 | 08:27 PM | Paid to JEYACHANDRAN RETAIL PRIVATE LIMITED Pallikarnai | ₹1,916
    UPI Transaction ID: 124052287480
    Paid by Union Bank of India 6504
    05 Jun, 2026 | 09:38 PM | Received from DRAVID DHASAN B | ₹630
    UPI Transaction ID: 002662976708
    Paid to ICICI Bank 0781
    23 Jun, 2026 | 03:04 PM | Self transfer to Union Bank of India 6504 | ₹30,000
    UPI Transaction ID: 617493345126
    Paid by ICICI Bank 0781
  `;
  assert.equal(isGooglePayStatement(sample), true);
  const { transactions, summary } = parseGooglePayStatement(sample);
  assert.equal(transactions.length, 4);
  assert.equal(summary.totalSent, 2266);
  assert.equal(summary.totalReceived, 630);
  assert.equal(summary.totalSelfTransfer, 30000);
  assert.equal(summary.reconciliationMatchPct, 100);
  assert.equal(transactions[3].isSelfTransfer, true);
  assert.equal(transactions[0].referenceId, '651806067235');
});

test('Bank Statement CSV: handles RFC-4180 quoted commas and Dr/Cr columns', () => {
  const csv = `
    Date,Narration,Debit,Credit,Ref
    01/06/2026,"UPI/ZOMATO/123456789012","₹1,916.00",,123456789012
    02/06/2026,"NEFT SALARY ACME CORP",,"₹50,000.00",NEFT99887766
    03/06/2026,"Opening Balance","10,000.00",,
  `;
  const txns = parseBankStatementCsv(csv);
  assert.equal(txns.length, 2);
  assert.equal(txns[0].amount, 1916);
  assert.equal(txns[0].type, 'DEBIT');
  assert.equal(txns[0].category, 'FOOD_DINING');
  assert.equal(txns[1].amount, 50000);
  assert.equal(txns[1].type, 'CREDIT');
});

test('Bank Statement PDF: Running Balance cross-validation determines DEBIT vs CREDIT', () => {
  const pdfText = `
    01/06/2026 | UPI/SWIGGY/651806067235 | 500.00 | 10,000.00
    02/06/2026 | UPI/APOLLO PHARMACY/651806067236 | 1,200.00 | 8,800.00
    03/06/2026 | IMPS REFUND REDBUS | 2,000.00 | 10,800.00
  `;
  const txns = parseBankStatementPdfText(pdfText);
  assert.equal(txns.length, 3);
  assert.equal(txns[1].type, 'DEBIT');
  assert.equal(txns[1].amount, 1200);
  assert.equal(txns[1].category, 'HEALTHCARE_INSURANCE');
  assert.equal(txns[2].type, 'CREDIT');
  assert.equal(txns[2].amount, 2000);
});

test('PhonePe UPI PDF: parses Paid to, Received from, Transaction ID', () => {
  const phonePe = `
    PhonePe Statement
    Jun 01, 2026
    Paid to ZEPTO MARKETPLACE
    DEBIT
    ₹299
    Transaction ID: T2606011030001234
    Jun 02, 2026
    Received from RAHUL K
    CREDIT
    ₹500
    Transaction ID: T2606021145005678
  `;
  const txns = parseBankStatementPdfText(phonePe);
  assert.equal(txns.length, 2);
  assert.equal(txns[0].type, 'DEBIT');
  assert.equal(txns[0].amount, 299);
  assert.equal(txns[0].category, 'SHOPPING_LIFESTYLE');
  assert.equal(txns[1].type, 'CREDIT');
  assert.equal(txns[1].amount, 500);
});

test('Validation & Deduplication: removes intra-batch & existing ledger duplicates', () => {
  const incoming = [
    {
      id: '1',
      rawText: 'Paid to ROOST AND ROAST',
      amount: 350,
      type: 'DEBIT',
      merchant: 'ROOST AND ROAST',
      category: 'FOOD_DINING',
      paymentMethod: 'UPI',
      date: '2026-06-01',
      confidence: 97,
      referenceId: '651806067235',
    },
    {
      id: '2',
      rawText: 'Duplicate same UPI ID',
      amount: 350,
      type: 'DEBIT',
      merchant: 'ROOST AND ROAST',
      category: 'FOOD_DINING',
      paymentMethod: 'UPI',
      date: '2026-06-01',
      confidence: 97,
      referenceId: '651806067235',
    },
    {
      id: '3',
      rawText: 'Already in ledger',
      amount: 1916,
      type: 'DEBIT',
      merchant: 'JEYACHANDRAN RETAIL',
      category: 'SHOPPING_LIFESTYLE',
      paymentMethod: 'UPI',
      date: '2026-06-01',
      confidence: 97,
      referenceId: '124052287480',
    },
    {
      id: '4',
      rawText: 'Invalid zero amount',
      amount: 0,
      type: 'DEBIT',
      merchant: 'BAD ROW',
      category: 'OTHER_EXPENSE',
      paymentMethod: 'UPI',
      date: '2026-06-01',
      confidence: 50,
    },
  ];
  const existing = [
    {
      id: 'ex-1',
      date: '2026-06-01',
      amount: 1916,
      merchant: 'JEYACHANDRAN RETAIL',
      description: 'Auto-Ingested | UPI:124052287480',
    },
  ];
  const report = validateAndDeduplicateStatementTransactions(incoming, existing, 'GPay');
  assert.equal(report.validTransactions.length, 1);
  assert.equal(report.duplicatesRemoved, 2);
  assert.equal(report.invalidSkipped, 1);
});

console.log(`\nAll ${passed} statement parser & validation tests passed.`);
