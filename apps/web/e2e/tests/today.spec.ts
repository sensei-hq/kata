import { expect, test } from './fixtures';

// Screen matrix row: Today (/). Clock pinned to the 2027-01-01 filler
// day so the composite plan resolves deterministically (PRD R-11-1).
test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2027-01-01T09:00:00') });
});

test('today shows foundation + filler block cards', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText(/Daily 108/).first()).toBeVisible();
  await expect(page.getByText(/COMBAT 30/).first()).toBeVisible();
  // Baseline Fit Test is due (never done) and renders first.
  const fitCard = page.getByRole('button', { name: /Weekly Fit Test due/ });
  await expect(fitCard).toBeVisible();
  const lunges = page.getByRole('button', { name: /Lunges, 0 of 108/ });
  await expect(lunges).toBeVisible();
  const fitBox = await fitCard.boundingBox();
  const lungesBox = await lunges.boundingBox();
  expect(fitBox).not.toBeNull();
  expect(lungesBox).not.toBeNull();
  expect(fitBox!.y).toBeLessThan(lungesBox!.y);
});

test('before start date, Today opens on today itself (no tomorrow preview jump)', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-31T10:00:00') });
  await page.goto('/');
  // Dec 31 is before the foundation start (Jan 1): baseline Fit Test
  // only — the initial view must not jump ahead to Jan 1's full plan.
  await expect(page.getByRole('button', { name: /Weekly Fit Test due/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Lunges, 0 of 108/ })).toHaveCount(0);
});

test('before plan start: only the baseline check-in shows', async ({ page }) => {
  await page.goto('/week');
  await page.getByRole('button', { name: /Wed, Dec 30, 2026/ }).click();
  await page.getByRole('link', { name: 'Home' }).click();
  await expect(page.getByRole('button', { name: /Weekly Fit Test due/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Lunges, 0 of 108/ })).toHaveCount(0);
  await expect(page.getByText(/Nothing planned/)).toHaveCount(0);
});
