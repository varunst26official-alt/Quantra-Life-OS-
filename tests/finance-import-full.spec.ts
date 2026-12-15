import { test, expect } from '@playwright/test';
import * as XLSX from 'xlsx';
import { setupAuthenticatedUser } from './fixtures/authHelper';

test.describe('Finance Import — Full Gap-Free E2E Suite', () => {
  test.beforeEach(async ({ page }) => {
    await setupAuthenticatedUser(page);
    await page.goto('/');
    await expect(page.getByText('QUANTRA')).toBeVisible();
    await page.getByRole('button', { name: /Finance/i }).first().click();
    const importBtn = page.getByRole('button', { name: /Import Statement/i }).first();
    await expect(importBtn).toBeVisible({ timeout: 10000 });
    await importBtn.click();
    await expect(page.getByText('100% On-Device & Zero-API')).toBeVisible();
  });

  test('rejects unrecognized file with inline error instead of fake sample holdings', async ({ page }) => {
    const fileInput = page.getByTestId('statement-file-input');
    await fileInput.setInputFiles({
      name: 'random-notes.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('just some random text without transactions'),
    });

    await expect(page.getByRole('alert')).toBeVisible();
    await expect(page.getByRole('alert')).toContainText(/No valid transactions found|Could not recognize/i);
    await expect(page.getByText('RELIANCE', { exact: true })).toHaveCount(0);
  });

  test('parses real .xlsx bank statement, supports inline row editing, imports, and deduplicates on re-upload', async ({ page }) => {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([
      ['Date', 'Narration', 'Debit', 'Credit', 'Ref No'],
      ['2026-12-01', 'UPI/ZOMATO/991122334455', 450, '', '991122334455'],
      ['2026-12-02', 'NEFT SALARY TECHCORP', '', 65000, 'NEFT20261202'],
    ]);
    XLSX.utils.book_append_sheet(wb, ws, 'Statement');
    const xlsxBuf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;

    await page.getByTestId('statement-file-input').setInputFiles({
      name: 'hdfc-dec-2026.xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer: xlsxBuf,
    });

    await expect(page.getByText('Review & Verify Parsed Items')).toBeVisible({ timeout: 10000 });
    await expect(page.getByText('ZOMATO', { exact: true })).toBeVisible();
    await expect(page.getByText(/TECHCORP/i).first()).toBeVisible();

    // Inline edit first row merchant (scoped inside modal dialog)
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Edit', exact: true }).first().click();
    const merchantInput = dialog.getByLabel('Edit merchant');
    await merchantInput.fill('ZOMATO DINNER');
    await dialog.getByRole('button', { name: 'Done', exact: true }).first().click();
    await expect(dialog.getByText('ZOMATO DINNER', { exact: true })).toBeVisible();

    // Commit import
    await page.getByRole('button', { name: /Confirm & Import/i }).click();
    await expect(page.getByText(/Successfully imported 2 items/i)).toBeVisible();

    // Wait for modal to close, then re-open and re-upload same .xlsx to verify deduplication
    await expect(page.getByText('100% On-Device & Zero-API')).toHaveCount(0, { timeout: 5000 });
    await page.getByRole('button', { name: /Import Statement/i }).first().click();
    await expect(page.getByText('100% On-Device & Zero-API')).toBeVisible();
    await page.getByTestId('statement-file-input').setInputFiles({
      name: 'hdfc-dec-2026.xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer: xlsxBuf,
    });

    await expect(page.getByRole('alert')).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole('alert')).toContainText(/duplicate\(s\) skipped|already in your ledger/i);
  });

  test('opens manual column mapper for custom CSV headers and parses mapped rows', async ({ page }) => {
    const customCsv = [
      'ColA,ColB,ColC,ColD',
      '556677889900,320.00,UPI/SWIGGY/556677889900,2026-12-05 14:30:00',
      '556677889901,180.00,UPI/UBER/556677889901,2026-12-06 09:15:00',
    ].join('\n');

    await page.getByTestId('statement-file-input').setInputFiles({
      name: 'custom-bank-export.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(customCsv),
    });

    await expect(page.getByText(/Map Columns: custom-bank-export.csv/i)).toBeVisible();
    await page.getByLabel('Date Column').selectOption('3');
    await page.getByLabel('Narration / Merchant').selectOption('2');
    await page.getByLabel('Debit / Withdrawal').selectOption('1');
    await page.getByLabel('Ref / UTR (optional)').selectOption('0');
    await page.getByRole('button', { name: /Apply Column Mapping/i }).click();

    await expect(page.getByText('Review & Verify Parsed Items')).toBeVisible({ timeout: 10000 });
    await expect(page.getByText('SWIGGY', { exact: true })).toBeVisible();
    await expect(page.getByText('UBER', { exact: true })).toBeVisible();
  });

  test('parses multi-line CAMS/NSDL CAS block without fabricating +15% market price', async ({ page }) => {
    const casText = [
      'Consolidated Account Statement',
      'Investor Name: Karthik R',
      'PAN: ABCDE1234F',
      'CAMS Direct',
      'Folio No: 1234567/89',
      'Parag Parikh Flexi Cap Fund Direct Growth - ISIN: INF879O01027',
      'Closing Unit Balance: 100.000',
      'NAV on 10-Dec-2026: 80.00',
      'Cost Value: 7,500.00',
      'Valuation: 8,000.00',
    ].join('\n');

    await page.getByTestId('statement-file-input').setInputFiles({
      name: 'cams-cas.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from(casText),
    });

    await expect(page.getByText('Review & Verify Parsed Items')).toBeVisible({ timeout: 10000 });
    await expect(page.getByText('100 units @ ₹80')).toBeVisible();
    await expect(page.getByText('₹8,000')).toBeVisible();
  });

  test('allows desktop users to access UPI SMS & Notifications tab and filters OTPs/ads', async ({ page }) => {
    const smsTab = page.getByRole('button', { name: /UPI SMS & Notifications/i });
    await expect(smsTab).toBeVisible();
    await smsTab.click();
    const textarea = page.getByPlaceholder(/Sent Rs\.450\.00/i);
    await expect(textarea).toBeVisible();

    await textarea.fill([
      'Your OTP is 482910 for Rs. 5,000 transaction. Do not share.',
      'Pre-approved personal loan of Rs. 5,00,000! Apply now.',
      'Sent Rs.485.00 from HDFC Bank A/c **1234 to SWIGGY on 29-OCT-24 via UPI Ref 4291823901. Avl Bal: Rs.42,150.00.',
      'Credited Rs 50,000.00 to ICICI A/c XX89 on 01-DEC-26 from ACME CORP SALARY UTR 99887766.',
    ].join('\n'));

    await page.getByRole('button', { name: /Parse SMS Locally/i }).click();
    await expect(page.getByText('Review & Verify Parsed Items')).toBeVisible({ timeout: 10000 });
    await expect(page.getByText('SWIGGY', { exact: true })).toBeVisible();
    await expect(page.getByText(/ACME CORP/i).first()).toBeVisible();
    await expect(page.getByText('-₹485.00')).toBeVisible();
    await expect(page.getByText('-₹42,150.00')).toHaveCount(0);
    await expect(page.getByText(/5,00,000/)).toHaveCount(1); // Only in raw textarea, never as a parsed row
  });

  test('parses JSON bank statement exports', async ({ page }) => {
    const jsonStatement = JSON.stringify([
      { date: '2026-12-10', narration: 'UPI/BIGBASKET/778899001122', debit: 1240, ref: '778899001122' },
      { date: '2026-12-11', narration: 'NEFT REFUND AMAZON', credit: 899, ref: 'NEFT889900' },
    ]);

    await page.getByTestId('statement-file-input').setInputFiles({
      name: 'bank-export.json',
      mimeType: 'application/json',
      buffer: Buffer.from(jsonStatement),
    });

    await expect(page.getByText('Review & Verify Parsed Items')).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(/BIGBASKET/i).first()).toBeVisible();
    await expect(page.getByText(/AMAZON/i).first()).toBeVisible();
  });

  test('parses real 66-page Google Pay PDF even when filename has no .pdf extension (Android content URI)', async ({ page }) => {
    const fs = await import('node:fs');
    const pdfPath = 'C:/Users/Admin/.gemini/antigravity/brain/9282e259-53be-4163-b3c8-d35c4935b146/.user_uploaded/media_1797361052476_cde7baa7.pdf';
    const pdfBuffer = fs.readFileSync(pdfPath);

    await page.getByTestId('statement-file-input').setInputFiles({
      name: 'document_1000045123',
      mimeType: 'application/octet-stream',
      buffer: pdfBuffer,
    });

    await expect(page.getByText('Review & Verify Parsed Items')).toBeVisible({ timeout: 25000 });
    await expect(page.getByText(/Google Pay UPI transactions/i)).toBeVisible();
    await expect(page.getByText(/ROOST AND ROAST/i).first()).toBeVisible();
    await expect(page.getByText('CDSL Demat')).toHaveCount(0);
  });
});
