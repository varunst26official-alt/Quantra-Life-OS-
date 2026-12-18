import { test, expect } from '@playwright/test';
import { setupAuthenticatedUser } from './fixtures/authHelper';

test.describe('Screen Time Monitor & Rehab Mode', () => {
  test.beforeEach(async ({ page }) => {
    await setupAuthenticatedUser(page);
    await page.goto('/');
    await expect(page.getByText('QUANTRA', { exact: true }).first()).toBeVisible();
  });

  test('displays Screen Time classification, time-of-day usage, suggestions, and Rehab Mode lock workflow', async ({ page }) => {
    // 1. Navigate to Productivity -> Screen Monitor & Rehab
    await page.getByRole('button', { name: /Productivity/i }).first().click();
    await expect(page.getByText('Make space for what matters')).toBeVisible();

    await page.getByRole('button', { name: /Screen Monitor & Rehab/i }).click();
    await expect(page.getByText('Screen Time Monitor & Rehab')).toBeVisible();

    // 2. Load Sample Day and verify KPIs & Time-of-Day Breakdown
    await page.getByRole('button', { name: /Load Sample Day/i }).click();
    await expect(page.getByText('Total Screen Time')).toBeVisible();
    await expect(page.getByText('Usage by Time of Day')).toBeVisible();
    await expect(page.getByText('Morning (06:00–11:59)')).toBeVisible();
    await expect(page.getByText('Late Night (21:00–05:59)')).toBeVisible();

    // 3. Verify HEALTHY, OVER USAGE, and ADDICTION classification badges
    await expect(page.getByText('HEALTHY', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('OVER USAGE', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('ADDICTION', { exact: true }).first()).toBeVisible();

    // 4. Apply a productivity suggestion to Rehab Mode
    const applyBtn = page.getByRole('button', { name: /Apply to Rehab/i }).first();
    await expect(applyBtn).toBeVisible();
    await applyBtn.click();

    // 5. Multi-select distracting used apps from the icon picker and lock them
    await page.getByRole('button', { name: /Select Distracting/i }).click();
    await expect(page.getByText(/selected/i).first()).toBeVisible();
    await page.getByRole('button', { name: /Lock \d+ Selected Apps/i }).click();

    // 6. Toggle Rehab Guard ON
    const guardBtn = page.getByRole('button', { name: /Rehab Guard:/i });
    await guardBtn.click();
    await expect(page.getByRole('button', { name: /Rehab Guard: ON/i })).toBeVisible();

    // 7. Preview Rehab Lock Shield & trigger 5-Min Emergency Unlock
    await page.getByRole('button', { name: /Preview Shield/i }).first().click();
    await expect(page.getByText('QUANTRA REHAB SHIELD', { exact: false })).toBeVisible();
    await page.getByRole('button', { name: /5-Min Emergency Unlock/i }).click();

    // 8. Verify override is recorded in Emergency Override Log
    await expect(page.getByText(/Emergency Override Log/i)).toBeVisible();
  });
});
