import { expect, test } from './fixtures';

// Dark mode (prefers-color-scheme: dark, app.css media block):
// core surfaces must render dark and stay readable — Today cards,
// the Fit Test staged surface incl. the level overlay on the
// animation, and Settings (profile + units).

test.use({ colorScheme: 'dark' });

async function bodyLuminance(page: import('@playwright/test').Page): Promise<number> {
  return page.evaluate(() => {
    const m = getComputedStyle(document.body).backgroundColor.match(/\d+/g)?.map(Number) ?? [];
    return m.length >= 3 ? 0.299 * m[0] + 0.587 * m[1] + 0.114 * m[2] : 255;
  });
}

async function advanceTo(page: import('@playwright/test').Page, title: string) {
  for (let i = 0; i < 40; i++) {
    const t = (await page.locator('.surya-sanskrit').first().textContent().catch(() => ''))?.trim() ?? '';
    if (t === title) return;
    await page.getByRole('button', { name: /^(Next|Done \/ skip ›)$/ }).first().dispatchEvent('click');
    await page.waitForTimeout(150);
  }
  throw new Error(`never reached ${title}`);
}

test('dark: today renders dark with readable cards', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: /Lunges, 0 of 108/ })).toBeVisible();
  expect(await bodyLuminance(page)).toBeLessThan(80);
});

test('dark: fit test level overlay sits on the animation and works', async ({ page }) => {
  await page.goto('/fit-test');
  await expect(page.getByRole('heading', { name: 'Scale' }).first()).toBeVisible();
  await advanceTo(page, 'Push-ups');
  const nav = page.locator('.fit-level-nav');
  await expect(nav).toBeVisible();
  await expect(page.locator('.fit-level-name')).toBeVisible();
  await page.getByRole('button', { name: 'Level 2: Standard' }).click();
  await expect(page.locator('.fit-level-name')).toContainText('Level 2 · Standard');
  await expect(page.getByRole('button', { name: 'Level 2: Standard' })).toHaveClass(/on/);
  expect(await bodyLuminance(page)).toBeLessThan(80);
});

test('dark: settings profile and units render dark', async ({ page }) => {
  await page.goto('/settings');
  await expect(page.getByRole('radiogroup', { name: 'Unit system' })).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Metric · kg/cm/km' })).toBeVisible();
  expect(await bodyLuminance(page)).toBeLessThan(80);
});
