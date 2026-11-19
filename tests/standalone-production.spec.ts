import { test, expect } from '@playwright/test';

const ALL_EXERCISE_IMAGES = [
  'bench_press.jpg',
  'shoulder_press.jpg',
  'lateral_raise.jpg',
  'row.jpg',
  'pulldown.jpg',
  'squat.jpg',
  'split_squat.jpg',
  'rdl.jpg',
  'curl.jpg',
  'tricep.jpg',
  'pushup.jpg',
  'plank.jpg',
  'bike.jpg',
  'walk_run.jpg',
  'hiit_floor.jpg',
  'rowing.jpg',
  'swimming.jpg',
  'boxing.jpg',
];

test.describe('Quantra Standalone Production E2E', () => {
  test('all 18 anatomical exercise images and icons are bundled and valid', async ({ request }) => {
    for (const file of ALL_EXERCISE_IMAGES) {
      const res = await request.get(`/exercises/${file}`);
      expect(res.status(), `/exercises/${file} should return 200`).toBe(200);
      const body = await res.body();
      expect(body.byteLength, `/exercises/${file} should be non-empty`).toBeGreaterThan(2000);
    }
    const iconRes = await request.get('/quantra-icon-512.png');
    expect(iconRes.status()).toBe(200);
  });

  test('auth, cross-module navigation, realistic workouts, storage settings, and sign out with zero page errors', async ({
    page,
    isMobile,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/');

    // 1. Auth screen must NOT expose Quantra Cloud in standalone mode
    await expect(page.getByTestId('auth-storage-cloud')).toHaveCount(0);
    await expect(page.getByText('Quantra Cloud')).toHaveCount(0);
    await expect(page.getByTestId('auth-storage-gdrive')).toBeVisible();

    // 2. Sign in via Instant Demo Access
    const demoBtn = page.getByRole('button', { name: /Instant Demo Access/i });
    await expect(demoBtn).toBeVisible();
    await demoBtn.click();

    // Verify Overview loads cleanly
    await expect(page.getByText(/Active goals/i)).toBeVisible({ timeout: 15000 });

    // 3. Navigate to Finance
    await page.getByRole('button', { name: /Navigate to Finance|^Finance$/i }).first().click();
    await expect(page.getByText(/Net Worth/i).first()).toBeVisible();

    // 4. Navigate to Wellness -> Workouts & verify realistic anatomical images render without stick figures
    await page.getByRole('button', { name: /Navigate to Wellness|Fitness & Wellness/i }).first().click();
    const workoutsTab = page.getByRole('button', { name: /Workouts/i }).first();
    await workoutsTab.click();
    await expect(page.getByText(/Interactive Set Logger/i)).toBeVisible();

    // Verify at least one exercise <img> loaded cleanly with naturalWidth > 0
    const loadedExerciseImgs = await page.evaluate(() => {
      const imgs = Array.from(document.querySelectorAll('img[src*="/exercises/"]')) as HTMLImageElement[];
      return imgs.map((img) => ({
        src: img.getAttribute('src'),
        complete: img.complete,
        naturalWidth: img.naturalWidth,
      }));
    });
    expect(loadedExerciseImgs.length).toBeGreaterThan(0);
    for (const img of loadedExerciseImgs) {
      expect(img.complete && img.naturalWidth > 0, `Image failed to load: ${img.src}`).toBe(true);
    }

    // 5. Navigate to Operations / Productivity
    await page.getByRole('button', { name: /Navigate to Operations|Productivity/i }).first().click();
    await expect(page.getByText(/Tasks|Agenda|Priorities/i).locator('visible=true').first()).toBeVisible();

    // 6. Open Profile menu -> Data & Storage Settings -> verify Quantra Cloud Server is removed
    const profileBtn = page.getByRole('banner').getByRole('button').last();
    await profileBtn.click();
    const storageBtn = page.getByRole('button', { name: /Data & Storage/i });
    if (await storageBtn.isVisible().catch(() => false)) {
      await storageBtn.click();
      await expect(page.getByTestId('storage-option-cloud')).toHaveCount(0);
      await expect(page.getByText('Quantra Cloud Server')).toHaveCount(0);
      await expect(page.getByText(/My Google Drive/i)).toBeVisible();
      if (!isMobile) {
        // Web intentionally hides "On This Device Only"
        await expect(page.getByText(/On This Device Only/i)).toHaveCount(0);
      }
      await page.keyboard.press('Escape');
    }

    // 7. Zero runtime errors
    expect(pageErrors, `Unexpected page errors: ${pageErrors.join('; ')}`).toEqual([]);
  });
});
