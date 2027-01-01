import { expect, test } from './fixtures';

// Screen matrix row: Library practice on the activity screen
// (replaces the old separate Focus/TV mode). Entry detail's Practice
// link opens /activity?practice=<slug>; Start runs the practice
// timer + loop counter on the same stage; Stop returns to Library.
test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2027-01-01T09:00:00') });
});

test('library practice runs on activity screen and stops back to library', async ({ page }) => {
  await page.goto('/library');
  await page.getByRole('button', { name: /Dead hang/ }).first().click();
  await page.getByRole('link', { name: /Practice/ }).click();

  await expect(page).toHaveURL(/\/activity\?practice=pull-dead-hang/);
  await expect(page.getByRole('heading', { name: 'Dead hang' })).toBeVisible();

  await page.getByRole('button', { name: 'Start practice' }).click();
  await expect(page).toHaveURL(/\/activity\?practice=/);
  await expect(page.getByText(/animation loops counted/)).toBeVisible();

  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  await expect(page).toHaveURL(/\/library$/);
});
