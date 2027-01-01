import { expect, test } from './fixtures';

// Screen matrix row: Library (/library). 64 moves, category chip
// filters the grid, tapping a tile opens the detail dialog with cues.
test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2027-01-01T09:00:00') });
});

test('pull filter narrows grid; tile opens cues dialog', async ({ page }) => {
  await page.goto('/library');
  await expect(page.getByText(/64 moves/).first()).toBeVisible();
  await expect(page.getByText('Standard push-up')).toBeVisible();

  await page.getByRole('button', { name: 'Pull', exact: true }).click();
  await expect(page.getByText(/10 shown/)).toBeVisible();
  await expect(page.getByText('Standard push-up')).toHaveCount(0);

  await page.getByRole('button', { name: /Dead hang/ }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Dead hang' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('heading', { name: 'Cues' })).toBeVisible();
  await expect(dialog.getByText(/Full grip/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toBeHidden();
});
