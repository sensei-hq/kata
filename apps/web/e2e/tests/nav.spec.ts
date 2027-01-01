import { expect, test } from './fixtures';

// Nav redesign: phone = mobile-first daily bar (Today · Active ·
// Library · Diet · Menu); wide = header Menu button; /configure is
// the TV-style tile menu with roving arrow-key focus.

test('phone daily bar: five items, Menu opens configure, tile reaches Settings', async ({
  page
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: 'Primary' });
  await expect(nav.getByRole('link', { name: 'Today' })).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Active' })).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Library' })).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Diet' })).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Menu' })).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Settings' })).toHaveCount(0);
  await expect(nav.getByRole('link', { name: 'Programs' })).toHaveCount(0);
  await expect(nav.getByRole('link', { name: 'Progress' })).toHaveCount(0);
  await expect(nav.getByRole('link', { name: 'History' })).toHaveCount(0);

  await nav.getByRole('link', { name: 'Menu' }).click();
  await page.waitForURL('**/configure');
  await expect(page.getByRole('heading', { name: 'Set things up' })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: /Settings/ })).toBeVisible();

  await page.getByRole('menuitem', { name: /Settings/ }).click();
  await page.waitForURL('**/settings');
});

test('wide: pill Menu opens TV menu, arrows move focus, Enter navigates', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  const menuBtn = page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'Menu' });
  await expect(menuBtn).toBeVisible();
  await menuBtn.click();
  await page.waitForURL('**/configure');

  const tiles = page.getByRole('menuitem');
  await expect(tiles).toHaveCount(12);
  await expect(tiles.nth(0)).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(tiles.nth(1)).toBeFocused(); // Week
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(tiles.nth(4)).toBeFocused(); // Programs
  await page.keyboard.press('Enter');
  await page.waitForURL('**/programs');
});

// Fit-to-window ("TV view"): no page scrolling on configure/session.

test('configure fits a short desktop window without scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 600 });
  await page.goto('/configure');
  const settings = page.getByRole('menuitem', { name: /Settings/ });
  await expect(settings).toBeVisible();
  const box = await settings.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.y + box!.height).toBeLessThanOrEqual(600);
  const scrollHeight = await page.evaluate(() => document.documentElement.scrollHeight);
  expect(scrollHeight).toBeLessThanOrEqual(600);
});

test('configure fits a short phone window without scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await page.goto('/configure');
  const settings = page.getByRole('menuitem', { name: /Settings/ });
  await expect(settings).toBeVisible();
  const box = await settings.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.y + box!.height).toBeLessThanOrEqual(700);
});

test('live session fits a short window without scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 600 });
  await page.goto('/activity?date=2027-01-01&exercise=lunges&from=/');
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  const stop = page.getByRole('button', { name: 'Stop', exact: true });
  await expect(stop).toBeVisible({ timeout: 15000 }); // voiced 10s Ready countdown first
  const box = await stop.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.y + box!.height).toBeLessThanOrEqual(600);
});

test('side rail (wide): Home Today Week Month Settings navigates', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  const rail = page.getByRole('navigation', { name: 'Primary' });
  await expect(rail).toBeVisible();
  await rail.getByRole('link', { name: 'Week' }).click();
  await expect(page).toHaveURL(/\/week$/);
  await expect(rail.getByRole('link', { name: 'Week' })).toHaveClass(/on/);
  await rail.getByRole('link', { name: 'Settings' }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await rail.getByRole('link', { name: 'Menu' }).click();
  await expect(page).toHaveURL(/\/configure$/);
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/\/$/);
  await page.mouse.move(10, 10);
  await rail.getByRole('link', { name: 'Home' }).click();
  await expect(page).toHaveURL(/\/$/);
});

test('side rail hidden on phone (bottom bar remains)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.getByRole('navigation', { name: 'Primary' })).toBeHidden();
});
