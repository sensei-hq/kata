import { expect, test } from './fixtures';

// Build-your-own workout: search/filter the library, set sets x reps
// with a descending pattern, save, and track it from Today with the
// planned total + variant prefilled in the activity setup.

test('builder creates a custom workout that tracks from Today', async ({ page }) => {
  await page.goto('/builder');
  await expect(page.getByRole('heading', { name: /Custom workout/ })).toBeVisible();
  await page.getByPlaceholder('e.g. Morning strength').fill('Morning Strength');

  await page.getByPlaceholder('Name or muscle…').fill('diamond');
  const diamondRow = page.locator('.builder-row', { hasText: 'Diamond push-up' });
  await expect(diamondRow).toBeVisible();
  await diamondRow.getByRole('button', { name: 'Add' }).click();
  await expect(diamondRow.getByText('Added')).toBeVisible();

  await page.getByPlaceholder('Name or muscle…').fill('');
  await page.getByRole('button', { name: 'Lower body' }).click();
  await expect(page.locator('.builder-row', { hasText: 'Standard push-up' })).toHaveCount(0);
  await page.getByRole('button', { name: 'All', exact: true }).click();
  await page.getByPlaceholder('Name or muscle…').fill('Standard push-up');
  await page.locator('.builder-row', { hasText: 'Standard push-up' }).getByRole('button', { name: 'Add' }).click();
  await page.getByPlaceholder('Name or muscle…').fill('');

  const diamondEx = page.locator('.builder-ex', { hasText: 'Diamond push-up' });
  await expect(diamondEx).toBeVisible();
  await diamondEx.locator('input[type="number"]').nth(1).fill('10');
  await diamondEx.getByRole('button', { name: 'Descending' }).click();
  await expect(diamondEx.getByText('10 · 8 · 6 = 24 reps')).toBeVisible();

  await page.getByRole('button', { name: 'Save workout' }).click();
  // goPath is SPA pushState (no load event) — assert Today content.
  await expect(page.getByText('Custom workout')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Morning Strength' })).toBeVisible();
  await expect(page.getByText(/0\/24 reps today/)).toBeVisible();
  await expect(page.locator('.nav-profile-item img')).toBeVisible();
  await expect(page.getByRole('link', { name: /Profile — Shao/ }).first()).toBeVisible();

  await page.locator('.suggestion-card', { hasText: 'Diamond push-up' }).getByRole('button', { name: 'Start' }).click();
  await expect(page.getByText('24', { exact: true }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Diamond', exact: true })).toHaveClass(/\bon\b/);
});

test('Les Mills program page lists exercises inside the videos', async ({ page }) => {
  await page.goto('/programs/les-mills-combat-hybrid');
  await expect(page.getByText('Inside the videos')).toBeVisible();
  await expect(page.getByText('Bear crawl').first()).toBeVisible();
  await expect(page.getByText('Knee strikes').first()).toBeVisible();
  await expect(page.getByText('Bicep curls').first()).toBeVisible();
});
