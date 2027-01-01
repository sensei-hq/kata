import { expect, test } from './fixtures';

// Screen matrix row: Week (/week). Filler week first; the Week-1
// two-track Tuesday (HIIT: Power) is reached via the Month grid.
test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2027-01-01T09:00:00') });
});

test('filler week shows COMBAT 30 and Sunday rest; month tap shows HIIT Power detail', async ({ page }) => {
  await page.goto('/week');
  await expect(page.getByText(/COMBAT 30/).first()).toBeVisible();
  await expect(page.getByText(/Rest/).first()).toBeVisible();
  await page.goto('/month');
  await page.getByRole('button', { name: /Tue, Jan 5, 2027/ }).click();
  await expect(page.getByText(/HIIT: Power/).first()).toBeVisible();
});
