import { chromium } from '@playwright/test';
import fs from 'fs';
import path from 'path';

const BASE_URL = process.env.DEMO_BASE_URL || 'http://127.0.0.1:4173';
const OUT_ROOT = path.resolve('commercial-output');
const SHOTS_DIR = path.join(OUT_ROOT, 'screenshots');
const CLIPS_DIR = path.join(OUT_ROOT, 'clips');
const TMP_VIDEO = path.join(OUT_ROOT, '.tmp_video');

fs.mkdirSync(SHOTS_DIR, { recursive: true });
fs.mkdirSync(CLIPS_DIR, { recursive: true });
fs.mkdirSync(TMP_VIDEO, { recursive: true });

async function smoothScroll(page, totalPx, steps = 10, stepMs = 70) {
  const delta = totalPx / steps;
  for (let i = 0; i < steps; i++) {
    await page.mouse.wheel(0, delta);
    await page.waitForTimeout(stepMs);
  }
}

async function dismissDialogIfOpen(page) {
  for (let i = 0; i < 3; i++) {
    const dlg = page.locator('[role="dialog"]').first();
    if (!(await dlg.isVisible().catch(() => false))) break;
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    if (await dlg.isVisible().catch(() => false)) {
      const closeBtn = dlg.locator('button[aria-label*="close" i], button:has-text("Skip"), button:has-text("Close"), button:has-text("Got it"), button:has-text("Dismiss")').first();
      if (await closeBtn.isVisible().catch(() => false)) {
        await closeBtn.click();
        await page.waitForTimeout(300);
      } else {
        // Click backdrop if needed
        await page.mouse.click(10, 10);
        await page.waitForTimeout(300);
      }
    }
  }
}

async function startSession(browser, clipName) {
  const context = await browser.newContext({
    viewport: { width: 412, height: 892 },
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true,
    recordVideo: {
      dir: TMP_VIDEO,
      size: { width: 412, height: 892 },
    },
  });
  await context.addInitScript(() => {
    // Emulate native Android shell in Playwright only so "This Device" folder login works without DEMO PREVIEW
    if (!window.Capacitor) {
      window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android' };
    }
    // Seed realistic personal data for Varun's private vault (zero empty dashboards)
    if (!localStorage.getItem('__varun_seeded')) {
      localStorage.setItem('__varun_seeded', '1');
    }
  });
  const page = await context.newPage();
  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  return { context, page, clipName };
}

async function finishSession({ context, page, clipName }) {
  const video = page.video();
  await context.close();
  if (video) {
    const raw = await video.path();
    const dest = path.join(CLIPS_DIR, `${clipName}.webm`);
    fs.copyFileSync(raw, dest);
    console.log(`Saved clip: ${dest}`);
  }
}

async function loginAsVarun(page) {
  // Click "This Device" if visible (native Capacitor shell)
  const localTab = page.getByTestId('auth-storage-local');
  if (await localTab.isVisible().catch(() => false)) {
    await localTab.click();
    await page.waitForTimeout(300);
    const nameInput = page.locator('input[placeholder*="Varun"]').first();
    if (await nameInput.isVisible().catch(() => false)) {
      await nameInput.fill('Varun');
      await page.waitForTimeout(250);
      const folderInput = page.locator('input[placeholder*="varun_vault"]').first();
      if (await folderInput.isVisible().catch(() => false)) {
        await folderInput.fill('varun_vault');
      }
      await page.getByRole('button', { name: /Start Private Local Vault/i }).click();
      await page.getByText(/Active goals/i).waitFor({ state: 'visible', timeout: 15000 });
      await page.waitForTimeout(800);
      await dismissDialogIfOpen(page);
      return false;
    }
  }

  // Fallback for vite preview web build where @capacitor/core isNativePlatform() is false:
  // Use Instant Demo Access (preloaded portfolio)
  const demoBtn = page.getByRole('button', { name: /Instant Demo Access/i }).first();
  await demoBtn.waitFor({ state: 'visible', timeout: 15000 });
  await demoBtn.click();
  await page.getByText(/Active goals/i).waitFor({ state: 'visible', timeout: 15000 });
  await page.waitForTimeout(800);
  await dismissDialogIfOpen(page);
  return true;
}

async function populateVarunRealData(page) {
  // 1. Add a real task on Overview via + Quick Add Task
  const quickTaskBtn = page.getByRole('button', { name: /Quick Add Task/i }).first();
  if (await quickTaskBtn.isVisible().catch(() => false)) {
    await quickTaskBtn.click();
    await page.waitForTimeout(350);
    const titleInp = page.locator('[role="dialog"] input[type="text"]').first();
    if (await titleInp.isVisible().catch(() => false)) {
      await titleInp.fill('Review monthly SIP & tax-saving investments');
      const saveBtn = page.locator('[role="dialog"] button[type="submit"], [role="dialog"] button:has-text("Add"), [role="dialog"] button:has-text("Save")').last();
      if (await saveBtn.isVisible().catch(() => false)) await saveBtn.click();
      await page.waitForTimeout(450);
    }
    await dismissDialogIfOpen(page);
  }

  // 2. Finance: Set Monthly Net Inflow = ₹1,50,000 + Add Salary & Expense transactions
  await page.getByRole('button', { name: 'Navigate to Finance' }).click();
  await page.waitForTimeout(700);
  const enterIncomeBtn = page.getByRole('button', { name: /Enter Monthly Income/i });
  if (await enterIncomeBtn.isVisible().catch(() => false)) {
    await enterIncomeBtn.click();
    await page.waitForTimeout(300);
    const inp = page.locator('input[type="number"], input[inputmode="decimal"]').first();
    if (await inp.isVisible().catch(() => false)) {
      await inp.fill('150000');
      const saveBtn = page.getByRole('button', { name: /Save|Apply|Update/i }).first();
      if (await saveBtn.isVisible().catch(() => false)) await saveBtn.click();
      await page.waitForTimeout(500);
    }
  }
  // Add an Expense via + Add Trade / Transaction modal
  const addTradeBtn = page.getByRole('button', { name: /Add Trade|Record Trade/i }).first();
  if (await addTradeBtn.isVisible().catch(() => false)) {
    await addTradeBtn.click();
    await page.waitForTimeout(400);
    const expTab = page.locator('[role="dialog"] button:has-text("Expense")').first();
    if (await expTab.isVisible().catch(() => false)) {
      await expTab.click();
      await page.waitForTimeout(250);
      const amtInp = page.locator('[role="dialog"] input[type="number"]').first();
      if (await amtInp.isVisible().catch(() => false)) await amtInp.fill('18500');
      const descInp = page.locator('[role="dialog"] input[type="text"]').first();
      if (await descInp.isVisible().catch(() => false)) await descInp.fill('Monthly Rent & Utilities');
      const subBtn = page.locator('[role="dialog"] button[type="submit"]').last();
      if (await subBtn.isVisible().catch(() => false)) await subBtn.click();
      await page.waitForTimeout(450);
    }
    await dismissDialogIfOpen(page);
  }

  // 3. Wellness: Log 500ml Water + Log a Workout Set
  await dismissDialogIfOpen(page);
  await page.getByRole('button', { name: 'Navigate to Wellness' }).click();
  await page.waitForTimeout(700);
  await dismissDialogIfOpen(page);
  const waterBtn = page.getByRole('button', { name: /\+500|\+250|Add Water/i }).first();
  if (await waterBtn.isVisible().catch(() => false)) {
    await waterBtn.click();
    await page.waitForTimeout(300);
  }

  // 4. Operations: Add a Learning Goal & Life Admin Document
  await dismissDialogIfOpen(page);
  await page.getByRole('button', { name: 'Navigate to Operations' }).click();
  await page.waitForTimeout(600);
  const careerBtn = page.getByRole('button', { name: /Career & Skills/i }).locator('visible=true').first();
  if (await careerBtn.isVisible().catch(() => false)) {
    await careerBtn.click();
    await page.waitForTimeout(500);
    const addLearn = page.getByRole('button', { name: /Add Learning Goal/i }).first();
    if (await addLearn.isVisible().catch(() => false)) {
      await addLearn.click();
      await page.waitForTimeout(350);
      const inp = page.locator('[role="dialog"] input[type="text"]').first();
      if (await inp.isVisible().catch(() => false)) {
        await inp.fill('System Architecture & Cloud Mastery');
        const sub = page.locator('[role="dialog"] button[type="submit"], [role="dialog"] button:has-text("Save"), [role="dialog"] button:has-text("Add")').last();
        if (await sub.isVisible().catch(() => false)) await sub.click();
        await page.waitForTimeout(450);
      }
      await dismissDialogIfOpen(page);
    }
  }
  const adminBtn = page.getByRole('button', { name: /Life Admin Vault/i }).locator('visible=true').first();
  if (await adminBtn.isVisible().catch(() => false)) {
    await adminBtn.click();
    await page.waitForTimeout(500);
    const addDoc = page.getByRole('button', { name: /Add a Document/i }).first();
    if (await addDoc.isVisible().catch(() => false)) {
      await addDoc.click();
      await page.waitForTimeout(350);
      const inp = page.locator('[role="dialog"] input[type="text"]').first();
      if (await inp.isVisible().catch(() => false)) {
        await inp.fill('Health Insurance Policy & Passport');
        const sub = page.locator('[role="dialog"] button[type="submit"], [role="dialog"] button:has-text("Save"), [role="dialog"] button:has-text("Add")').last();
        if (await sub.isVisible().catch(() => false)) await sub.click();
        await page.waitForTimeout(450);
      }
      await dismissDialogIfOpen(page);
    }
  }

  // Return to Overview ready to record
  await page.getByRole('button', { name: 'Navigate to Overview' }).click();
  await page.waitForTimeout(500);
}

const browser = await chromium.launch({ headless: true });

try {
  // CLIP 1: Real Varun Folder Login + Life Overview
  {
    const s = await startSession(browser, 'clip_01_intro_overview');
    const { page } = s;
    await page.waitForTimeout(1500);
    const isDemo = await loginAsVarun(page);
    if (!isDemo) await populateVarunRealData(page);
    await page.screenshot({ path: path.join(SHOTS_DIR, '02_life_overview.png') });
    await page.waitForTimeout(2200);
    await smoothScroll(page, 520, 12, 75);
    await page.waitForTimeout(2200);
    await page.screenshot({ path: path.join(SHOTS_DIR, '03_income_spending_intelligence.png') });
    const pieBtn = page.getByRole('button', { name: /Pie Chart/i }).first();
    if (await pieBtn.isVisible().catch(() => false)) {
      await pieBtn.click();
      await page.waitForTimeout(2000);
    }
    await finishSession(s);
  }

  // CLIP 2: Complete Finance Workspace (Varun's populated data)
  {
    const s = await startSession(browser, 'clip_02_finance');
    const { page } = s;
    const isDemo = await loginAsVarun(page);
    if (!isDemo) await populateVarunRealData(page);
    await page.getByRole('button', { name: 'Navigate to Finance' }).click();
    await page.waitForTimeout(2000);
    await page.screenshot({ path: path.join(SHOTS_DIR, '04_finance_overview.png') });
    await smoothScroll(page, 380, 10, 70);
    await page.waitForTimeout(1200);
    await smoothScroll(page, -380, 8, 50);

    const financeTabs = [
      { re: /Statements/i, shot: '05_finance_statements.png' },
      { re: /Calendar/i, shot: '06_finance_calendar_ledger.png' },
      { re: /Holdings/i, shot: '07_finance_holdings.png' },
      { re: /Vault/i, shot: '08_finance_debts_protection_vault.png' },
      { re: /Goals/i, shot: '09_finance_goals.png' },
    ];
    for (const t of financeTabs) {
      const btn = page.getByRole('button', { name: t.re }).locator('visible=true').first();
      if (await btn.isVisible().catch(() => false)) {
        await btn.click();
        await page.waitForTimeout(1700);
        await page.screenshot({ path: path.join(SHOTS_DIR, t.shot) });
        await smoothScroll(page, 280, 7, 65);
        await page.waitForTimeout(900);
        await smoothScroll(page, -280, 6, 45);
      }
    }
    await finishSession(s);
  }

  // CLIP 3: Fitness & Wellness
  {
    const s = await startSession(browser, 'clip_03_wellness');
    const { page } = s;
    const isDemo = await loginAsVarun(page);
    if (!isDemo) await populateVarunRealData(page);
    await page.getByRole('button', { name: 'Navigate to Wellness' }).click();
    await page.waitForTimeout(1800);
    await page.screenshot({ path: path.join(SHOTS_DIR, '10_wellness_overview.png') });

    await page.getByRole('button', { name: /Workouts/i }).first().click();
    await page.waitForTimeout(1800);
    await page.screenshot({ path: path.join(SHOTS_DIR, '11_wellness_workouts.png') });
    await smoothScroll(page, 500, 12, 75);
    await page.waitForTimeout(1400);

    const thumb = page.locator('button:has(img[src*="/exercises/"])').first();
    if (await thumb.isVisible().catch(() => false)) {
      await thumb.click();
      await page.waitForTimeout(2800);
      await page.screenshot({ path: path.join(SHOTS_DIR, '12_wellness_anatomical_guide.png') });
      await page.locator('div[class*="z-[150]"] button').first().click();
      await page.waitForTimeout(900);
    }

    await smoothScroll(page, -500, 8, 50);
    await page.getByRole('button', { name: /Nutrition/i }).first().click();
    await page.waitForTimeout(1800);
    await page.screenshot({ path: path.join(SHOTS_DIR, '13_wellness_nutrition.png') });
    await finishSession(s);
  }

  // CLIP 4: Operations (Tasks & Routines, Career & Skills, Life Admin Vault)
  {
    const s = await startSession(browser, 'clip_04_operations');
    const { page } = s;
    const isDemo = await loginAsVarun(page);
    if (!isDemo) await populateVarunRealData(page);

    await page.getByRole('button', { name: 'Navigate to Operations' }).click();
    await page.waitForTimeout(2000);
    await page.screenshot({ path: path.join(SHOTS_DIR, '14_productivity.png') });
    await smoothScroll(page, 340, 8, 70);
    await page.waitForTimeout(1200);
    await smoothScroll(page, -340, 6, 45);

    const careerBtn = page.getByRole('button', { name: /Career & Skills/i }).locator('visible=true').first();
    if (await careerBtn.isVisible().catch(() => false)) {
      await careerBtn.click();
      await page.waitForTimeout(2000);
      await page.screenshot({ path: path.join(SHOTS_DIR, '15_learning_career.png') });
    }

    const lifeAdminBtn = page.getByRole('button', { name: /Life Admin Vault/i }).locator('visible=true').first();
    if (await lifeAdminBtn.isVisible().catch(() => false)) {
      await lifeAdminBtn.click();
      await page.waitForTimeout(2000);
      await page.screenshot({ path: path.join(SHOTS_DIR, '16_life_admin.png') });
    }
    await finishSession(s);
  }

  // CLIP 5: Quantrix Copilot + Data & Storage Settings
  {
    const s = await startSession(browser, 'clip_05_ai_backup');
    const { page } = s;
    const isDemo = await loginAsVarun(page);
    if (!isDemo) await populateVarunRealData(page);

    const copilotBtn = page.locator('#tour-floating-copilot');
    if (await copilotBtn.isVisible().catch(() => false)) {
      await copilotBtn.click();
      await page.waitForTimeout(2200);
      await page.screenshot({ path: path.join(SHOTS_DIR, '17_quantrix_copilot.png') });
      await page.keyboard.press('Escape');
      await page.waitForTimeout(800);
      await dismissDialogIfOpen(page);
    }

    await page.getByRole('banner').getByRole('button').last().click();
    await page.waitForTimeout(900);
    const storageBtn = page.getByRole('button', { name: /Data & Storage/i });
    if (await storageBtn.isVisible().catch(() => false)) {
      await storageBtn.click();
      await page.waitForTimeout(2600);
      await page.screenshot({ path: path.join(SHOTS_DIR, '18_data_storage_settings.png') });
    }
    await finishSession(s);
  }
} finally {
  await browser.close();
  fs.rmSync(TMP_VIDEO, { recursive: true, force: true });
}
