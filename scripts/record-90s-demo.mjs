import { chromium } from '@playwright/test';
import fs from 'fs';
import path from 'path';

const BASE_URL = process.env.DEMO_BASE_URL || 'http://127.0.0.1:4173';
const OUT_VIDEO = path.resolve('quantra-demo-90s.webm');
const TMP_DIR = path.resolve('.tmp-demo-video');

fs.mkdirSync(TMP_DIR, { recursive: true });

async function smoothScroll(page, totalPx, steps = 12, stepMs = 80) {
  const delta = totalPx / steps;
  for (let i = 0; i < steps; i++) {
    await page.mouse.wheel(0, delta);
    await page.waitForTimeout(stepMs);
  }
}

async function setCaption(page, badge, text) {
  await page.evaluate(
    ({ badgeText, bodyText }) => {
      let el = document.getElementById('quantra-demo-caption');
      if (!el) {
        el = document.createElement('div');
        el.id = 'quantra-demo-caption';
        el.style.cssText = [
          'position:fixed',
          'left:14px',
          'right:14px',
          'bottom:78px',
          'z-index:999999',
          'pointer-events:none',
          'background:rgba(15,35,64,0.93)',
          'border:1px solid rgba(226,192,125,0.45)',
          'border-radius:16px',
          'padding:10px 14px',
          'box-shadow:0 12px 28px rgba(0,0,0,0.28)',
          'backdrop-filter:blur(8px)',
          'font-family:system-ui,-apple-system,Segoe UI,sans-serif',
          'transition:opacity 0.25s ease',
        ].join(';');
        document.body.appendChild(el);
      }
      el.innerHTML =
        `<div style="font-size:10px;font-weight:800;letter-spacing:0.08em;text-transform:uppercase;color:#e2c07d;margin-bottom:3px;">${badgeText}</div>` +
        `<div style="font-size:12.5px;line-height:1.35;font-weight:600;color:#fbfaf6;">${bodyText}</div>`;
    },
    { badgeText: badge, bodyText: text }
  );
}

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 412, height: 892 },
  isMobile: true,
  hasTouch: true,
  recordVideo: {
    dir: TMP_DIR,
    size: { width: 412, height: 892 },
  },
});

const page = await context.newPage();
const startTs = Date.now();

try {
  // 0:00 - 0:14: Auth Screen
  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  await setCaption(
    page,
    '01 · 100% Private Storage',
    'Store everything on your device or sync privately to your own Google Drive — zero central server.'
  );
  await page.waitForTimeout(3000);
  await smoothScroll(page, 380, 10, 90);
  await page.waitForTimeout(3000);
  await smoothScroll(page, -380, 8, 70);
  await page.waitForTimeout(2000);

  const demoBtn = page.getByRole('button', { name: /Instant Demo Access/i });
  await demoBtn.click();
  await page.getByText(/Active goals/i).waitFor({ state: 'visible', timeout: 15000 });
  await page.waitForTimeout(1200);
  if (await page.locator('[role="dialog"]').isVisible().catch(() => false)) {
    await page.keyboard.press('Escape');
    await page.waitForTimeout(700);
  }

  // 0:14 - 0:30: Life Overview Tour
  await setCaption(
    page,
    '02 · Life Overview',
    'Goals, daily tasks, net worth, wellness check-in, and interactive cash flow analytics in one view.'
  );
  await page.waitForTimeout(3500);
  await smoothScroll(page, 450, 14, 90);
  await page.waitForTimeout(3500);
  await smoothScroll(page, 450, 14, 90);
  await page.waitForTimeout(3000);
  await smoothScroll(page, -900, 10, 60);
  await page.waitForTimeout(1500);

  // 0:30 - 0:46: Finance Workspace
  await page.getByRole('button', { name: 'Navigate to Finance' }).click();
  await setCaption(
    page,
    '03 · Private Finance & Wealth',
    'Track expenses, income, investments, and inflation-adjusted goals with local bank & UPI imports.'
  );
  await page.waitForTimeout(4000);
  await smoothScroll(page, 500, 14, 90);
  await page.waitForTimeout(4000);
  await smoothScroll(page, 500, 14, 90);
  await page.waitForTimeout(3000);

  // 0:46 - 1:08: Wellness -> Workouts -> Form Guide Modal
  await page.getByRole('button', { name: 'Navigate to Wellness' }).click();
  await page.waitForTimeout(1500);
  await page.getByRole('button', { name: /Workouts/i }).first().click();
  await setCaption(
    page,
    '04 · Workouts & Anatomical Guides',
    'Follow today’s custom workout plan, log sets with a rest timer, and view 2-frame anatomical form guides.'
  );
  await page.waitForTimeout(3000);
  await smoothScroll(page, 520, 14, 90);
  await page.waitForTimeout(2500);

  const exerciseThumb = page.locator('button:has(img[src*="/exercises/"])').first();
  if (await exerciseThumb.isVisible().catch(() => false)) {
    await exerciseThumb.click();
    await page.waitForTimeout(5500);
    await page.locator('div[class*="z-[150]"] button').first().click();
    await page.waitForTimeout(1500);
  }

  await smoothScroll(page, 450, 12, 90);
  await page.waitForTimeout(2500);
  await smoothScroll(page, -970, 10, 60);
  await page.waitForTimeout(1000);

  // 1:08 - 1:18: Nutrition & Operations
  await setCaption(
    page,
    '05 · Nutrition & Daily Operations',
    'Localized meal plans, hydration tracking, and prioritized daily tasks — all offline-first.'
  );
  await page.getByRole('button', { name: /Nutrition/i }).first().click();
  await page.waitForTimeout(3500);
  await page.getByRole('button', { name: 'Navigate to Operations' }).click();
  await page.waitForTimeout(3500);
  await smoothScroll(page, 350, 10, 80);
  await page.waitForTimeout(2000);

  // 1:18 - 1:30: Profile -> Data & Storage Settings
  await smoothScroll(page, -350, 8, 60);
  await page.waitForTimeout(800);
  await page.getByRole('banner').getByRole('button').last().click();
  await page.waitForTimeout(1200);
  await setCaption(
    page,
    '06 · Your Data, Your Vault',
    'Switch between On-Device folders and Google Drive appDataFolder, or export encrypted backups anytime.'
  );
  const storageBtn = page.getByRole('button', { name: /Data & Storage/i });
  if (await storageBtn.isVisible().catch(() => false)) {
    await storageBtn.click();
    await page.waitForTimeout(5500);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(1000);
  }

  const elapsed = Date.now() - startTs;
  if (elapsed < 87000) {
    await page.waitForTimeout(87000 - elapsed);
  }
} finally {
  const video = page.video();
  await context.close();
  await browser.close();
  if (video) {
    const rawPath = await video.path();
    fs.copyFileSync(rawPath, OUT_VIDEO);
    fs.rmSync(TMP_DIR, { recursive: true, force: true });
    console.log(`Saved captioned video (${Math.round((Date.now() - startTs) / 1000)}s): ${OUT_VIDEO}`);
  }
}
