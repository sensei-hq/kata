import { expect, test } from './fixtures';

// Screen matrix row: full Calendar. Legacy /calendar redirects into
// the active Les Mills program; Full Calendar mode shows the
// Filler + Week 1…9 grid, and tapping a cell loads its day detail.
test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2027-01-01T09:00:00') });
});

test('full calendar grid renders and day tap loads detail', async ({ page }) => {
  await page.goto('/calendar');
  await page.waitForURL(/les-mills-combat-hybrid/);
  await page.getByRole('button', { name: 'Full Calendar' }).click();
  await expect(page.getByText('Week 1', { exact: true })).toBeAttached();
  await expect(page.getByText('Week 9', { exact: true })).toBeAttached();
  await page.getByRole('button', { name: /Tue, Jan 5, 2027/ }).click();
  await expect(page.getByRole('heading', { name: 'Tue, Jan 5, 2027' })).toBeVisible();
});
