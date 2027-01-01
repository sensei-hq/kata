import { expect, test } from './fixtures';

// Screen matrix row: Progress (/progress, My Chibi). Base switch
// persists aria-pressed state; stage dot updates the stage name.
test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2027-01-01T09:00:00') });
});

test('chibi base switch and stage dot update state', async ({ page }) => {
  await page.goto('/progress');
  await expect(page.getByText(/Your chibi/).first()).toBeVisible();

  const baseGroup = page.getByRole('group', { name: 'Choose your chibi base' });
  await baseGroup.getByRole('button', { name: 'Shao' }).click();
  await expect(baseGroup.getByRole('button', { name: 'Shao' })).toHaveAttribute(
    'aria-pressed',
    'true'
  );

  await page
    .getByRole('group', { name: 'Jump to a stage' })
    .getByRole('button', { name: '3', exact: true })
    .click();
  await expect(page.getByText(/Stage 3/).first()).toBeVisible();
});
