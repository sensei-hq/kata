import { expect, test } from './fixtures';

// Screen: Surya starting page (staged exercise, R-12-16) — stage tabs
// left, pose header + animation middle, countdown/target/progress
// right. Tabs and Prev/Next cycle the pose header; Start runs the
// 10-second Ready·Set·Go countdown, then the bout begins in place.
test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2027-01-01T09:00:00') });
});

test('surya setup: tabs and Next cycle poses; countdown starts session', async ({ page }) => {
  await page.goto('/daily-108');
  await page.getByRole('button', { name: /Surya Namaskar/ }).first().click();

  await expect(page.locator('.surya-sanskrit')).toHaveText('Pranamasana');
  await expect(page.locator('.surya-pose-head .surya-breath')).toHaveText('exhale');
  await expect(page.locator('.start-count')).toHaveText('10');

  await page.getByRole('button', { name: 'Next stage' }).click();
  await expect(page.locator('.surya-sanskrit')).toHaveText('Hasta Uttanasana');
  await expect(page.locator('.surya-pose-head .surya-breath')).toHaveText('inhale');

  await page.locator('.surya-tab').nth(3).click();
  await expect(page.locator('.surya-sanskrit')).toHaveText('Ashwa Sanchalanasana');
  await expect(page.locator('.surya-lead')).toContainText('Lead with the right leg');

  await page.locator('.surya-tab').nth(11).click();
  await page.getByRole('button', { name: 'Next stage' }).click();
  await expect(page.locator('.surya-sanskrit')).toHaveText('Pranamasana');

  // Start begins the countdown (fake clock frozen at 10); advancing
  // it fires the ticks and the session begins in place.
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(page.locator('.start-count')).toHaveText('10');
  await page.clock.fastForward(10_000);
  await expect(page.getByRole('button', { name: 'Stop', exact: true })).toBeVisible();
  await expect(page.getByText(/round 1/).first()).toBeVisible();
});
