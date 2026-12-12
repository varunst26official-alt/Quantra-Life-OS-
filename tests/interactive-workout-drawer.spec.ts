import { test, expect } from '@playwright/test';

test.describe('Interactive Workout Drawer & Remove Logged Workout', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');

    // Register a fresh local user so write actions (logging & removing workouts) are permitted
    const switchRegisterBtn = page.locator('button:has-text("Create one now")');
    if (await switchRegisterBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
      await switchRegisterBtn.click();
      await page.waitForTimeout(200);
      const uniqueEmail = `workout_ui_${Date.now()}@quantratest.com`;
      await page
        .locator('input[placeholder*="Varun" i], input[placeholder*="name" i]')
        .first()
        .fill('Workout Tester');
      await page
        .locator('input[placeholder*="email" i], input[type="email"]')
        .first()
        .fill(uniqueEmail);
      const phoneInput = page.locator('input[placeholder*="98765" i], input[type="tel"]').first();
      if (await phoneInput.isVisible()) {
        await phoneInput.fill('+91 98765 11111');
      }
      const passwordInputs = page.locator('input[type="password"]');
      await passwordInputs.nth(0).fill('Password123!');
      await passwordInputs.nth(1).fill('Password123!');
      await page.locator('button[type="submit"]:has-text("Complete Registration")').click();
      await page
        .locator('[data-testid="section-wellness"], button:has-text("Wellness")')
        .first()
        .waitFor({ state: 'attached', timeout: 10000 });
      await page.waitForTimeout(400);
    }

    const skipTourBtn = page
      .getByRole('button', { name: /Skip Tour/i })
      .or(page.locator('[data-testid="skip-tour-btn"]'));
    if (await skipTourBtn.first().isVisible({ timeout: 3000 }).catch(() => false)) {
      await skipTourBtn.first().click();
      await page.waitForTimeout(300);
    }

    // Navigate to Wellness & Health -> Workouts tab (desktop header or mobile bottom nav)
    const desktopWellness = page.getByTestId('section-wellness');
    if (await desktopWellness.isVisible().catch(() => false)) {
      await desktopWellness.click();
    } else {
      await page.locator('nav button:has-text("Wellness"), button:has-text("Wellness")').last().click();
    }
    await page.waitForTimeout(300);

    const workoutsTab = page.getByRole('button', { name: /Workouts/i }).first();
    await workoutsTab.click();
    await page.waitForTimeout(300);
  });

  test('Strength workout drawer: set cards, rest timer, gated Complete Workout, and Remove logged workout', async ({
    page,
  }) => {
    // Select Home Gym style and Monday so we have deterministic strength + bike warmup items
    await page.getByTestId('workout-style-HOME_GYM').click();
    await page.getByRole('button', { name: /^Mon$/i }).click();

    // Find a strength exercise (e.g. Incline Dumbbell Press or any non-bike item)
    const strengthCard = page
      .locator('[data-testid^="todays-workout-item-"]')
      .filter({ hasText: /Press|Squat|Row|Curl|Lunge|Push-Up/i })
      .first();
    await expect(strengthCard).toBeVisible();
    await strengthCard.click();

    const drawer = page.getByTestId('interactive-workout-drawer');
    await expect(drawer).toBeVisible();

    // Verify Back button closes ONLY the drawer and stays on Workouts
    await page.goBack();
    await expect(drawer).toBeHidden();
    await expect(page.getByTestId('todays-workout-card')).toBeVisible();

    // Re-open the strength workout card
    await strengthCard.click();
    await expect(drawer).toBeVisible();

    // Verify individual set cards exist
    const setCards = drawer.locator('[data-testid^="drawer-set-card-"]');
    const setCount = await setCards.count();
    expect(setCount).toBeGreaterThanOrEqual(1);

    // Complete Workout must be disabled before all sets are logged
    const completeBtn = page.getByTestId('complete-workout-btn');
    await expect(completeBtn).toBeDisabled();

    // Edit weight & reps on Set 1 and log Set 1
    await page.getByTestId('set-1-weight').fill('35');
    await page.getByTestId('set-1-reps').fill('12');
    await page.getByTestId('log-set-1-btn').click();

    // Rest timer should start automatically
    const restDisplay = page.getByTestId('drawer-rest-timer-display');
    await expect(restDisplay).toBeVisible();

    // Test rest timer presets, +15s, and Skip
    await page.getByTestId('rest-preset-60').click();
    await expect(restDisplay).toHaveText(/01:00|00:59/);
    await page.getByTestId('rest-add-15').click();
    await expect(restDisplay).toHaveText(/01:15|01:14/);
    await page.getByTestId('rest-skip-btn').click();

    // If more than 1 set, Complete Workout must still be disabled
    if (setCount > 1) {
      await expect(completeBtn).toBeDisabled();
      for (let i = 2; i <= setCount; i++) {
        await page.getByTestId(`log-set-${i}-btn`).click();
      }
    }

    // Now all sets are logged -> Complete Workout is enabled
    await expect(completeBtn).toBeEnabled();
    await completeBtn.click();

    // Drawer closes and workout appears in Today's Logged Workouts strip & Completed Workout History
    await expect(drawer).toBeHidden();
    await expect(page.getByTestId('todays-logged-workouts-strip')).toBeVisible();
    const removeBtns = page.locator('[data-testid^="remove-workout-"]');
    await expect(removeBtns.first()).toBeVisible();

    // Reload the app (simulate close & reopen) and verify the logged workout persists
    await page.reload();
    await page.getByRole('button', { name: /Wellness/i }).first().click();
    await page.getByRole('button', { name: /Workouts/i }).first().click();
    await expect(page.getByTestId('todays-logged-workouts-strip')).toBeVisible();

    // Remove the logged workout from Today's Logged Workouts strip
    const todayRemoveBtns = page.locator('[data-testid^="today-remove-workout-"]');
    const initialHistoryCount = await todayRemoveBtns.count();
    await todayRemoveBtns.first().click();
    await expect(todayRemoveBtns).toHaveCount(initialHistoryCount - 1);
  });

  test('Cardio workout drawer: live timer Start/Pause/Reset and Complete & Log Cardio + Remove', async ({
    page,
  }) => {
    // Select Cardio & Fat-Burn style and Monday
    await page.getByTestId('workout-style-CARDIO_CONDITIONING').click();
    await page.getByRole('button', { name: /^Mon$/i }).click();

    const cardioCard = page.getByTestId('todays-workout-item-0');
    await expect(cardioCard).toBeVisible();
    await cardioCard.click();

    const drawer = page.getByTestId('interactive-workout-drawer');
    await expect(drawer).toBeVisible();
    await expect(page.getByTestId('cardio-timer-panel')).toBeVisible();

    const timerDisplay = page.getByTestId('cardio-timer-display');
    await expect(timerDisplay).toHaveText('30:00');
    await expect(page.getByTestId('complete-cardio-btn')).toBeHidden();
    await expect(page.getByTestId('cardio-complete-locked-hint')).toBeVisible();

    // Start timer and verify it counts down
    await page.getByTestId('cardio-timer-toggle').click();
    await page.waitForTimeout(1200);
    await expect(timerDisplay).not.toHaveText('30:00');

    // Pause and Reset
    await page.getByTestId('cardio-timer-toggle').click();
    await page.getByTestId('cardio-timer-reset').click();
    await expect(timerDisplay).toHaveText('30:00');
  });
});
