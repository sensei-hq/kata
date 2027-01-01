import { expect, test } from './fixtures';

// Screen matrix row: Month (/month). January 2027 grid; tapping a
// day cell updates the detail checklist below the grid.
test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2027-01-01T09:00:00') });
});

test('month grid and day tap updates detail', async ({ page }) => {
  await page.goto('/month');
  await expect(page.getByText(/January 2027/).first()).toBeVisible();
  await page.getByRole('button', { name: /Fri, Jan 1, 2027, today/ }).click();
  await expect(page.getByRole('button', { name: /Lunges, 0 of 108/ })).toBeVisible();
});
