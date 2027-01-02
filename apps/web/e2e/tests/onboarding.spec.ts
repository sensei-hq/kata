import { expect, test } from '@playwright/test';
import { completeMagicLinkSignIn, interceptAuthApi } from './simAuth';

// Sign-in + onboarding (real first run — this spec deliberately
// imports '@playwright/test' instead of './fixtures' so no session
// or profile is seeded): empty device shows the sign-in gate; an
// unknown email drops into one-time onboarding (email prefilled);
// saving persists the session in localStorage; logout returns to
// the gate and the next magic-link login lands back in the app
// (prod-only profile: no local tiles/shortcuts); the Settings
// gender edit drives the Fit Test chibi sex base.

async function waitProfile(page: import('@playwright/test').Page, gender: string) {
  await page.waitForFunction(
    async (g) => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const req = indexedDB.open('kata');
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      const rows = await new Promise<Array<{ gender?: string }>>((resolve, reject) => {
        const req = db.transaction('profiles', 'readonly').objectStore('profiles').getAll();
        req.onsuccess = () => resolve(req.result as Array<{ gender?: string }>);
        req.onerror = () => reject(req.error);
      });
      db.close();
      return rows.some((r) => r.gender === g);
    },
    gender
  );
}

async function completeOnboarding(page: import('@playwright/test').Page) {
  await interceptAuthApi(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await page.getByPlaceholder('you@example.com').fill('test@example.com');
  await page.getByRole('button', { name: 'Continue' }).click();
  // Link requested: waiting state only — setup comes after sign-in.
  await expect(page.getByText(/sign-in link to test@example\.com/)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Quick setup' })).toHaveCount(0);
  await completeMagicLinkSignIn(page, 'test@example.com');
  await expect(page.getByRole('heading', { name: 'Quick setup' })).toBeVisible();
  await expect(page.getByPlaceholder('you@example.com')).toHaveValue('test@example.com');
  await page.getByPlaceholder('Your name').fill('Test User');
  await page.getByRole('button', { name: /Male · Shao/ }).click();
  await page.getByPlaceholder('Years').fill('30');
  await page.getByPlaceholder('e.g. 175').fill('175');
  // Wizard: basics -> activity -> goal -> food -> body/time (defaults kept).
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Save & start' }).click();
  await expect(page.getByRole('heading', { name: 'Quick setup' })).toHaveCount(0);
  // First-ever profile gets the media-scan step — skip it here.
  await page.getByRole('button', { name: 'Skip for now' }).click({ timeout: 4000 }).catch(() => {});
  await waitProfile(page, 'male');
}

test('first run signs in by email, onboards, caches session, persists', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText('Enter a valid email')).toBeVisible();
  await completeOnboarding(page);
  expect(await page.evaluate(() => localStorage.getItem('kata-session'))).toBe('test@example.com');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Sign in' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Quick setup' })).toHaveCount(0);
  const profile = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((res, rej) => { const r = indexedDB.open('kata'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    const rows = await new Promise<Array<{ userId: string; email: string }>>((res, rej) => { const r = db.transaction('profiles').objectStore('profiles').getAll(); r.onsuccess = () => res(r.result as Array<{ userId: string; email: string }>); r.onerror = () => rej(r.error); });
    db.close();
    return rows[0];
  });
  expect(profile.email).toBe('test@example.com');
  expect(profile.userId).toMatch(/^u-[0-9a-f]{8}$/);
});

test('logout returns to sign-in; magic-link login returns to the app', async ({ page }) => {
  await completeOnboarding(page);
  await page.goto('/settings');
  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  // Prod-only gate: no local profile tiles, no name shown.
  await expect(page.locator('.login-profile')).toHaveCount(0);
  await expect(page.getByText('Test User')).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('kata-session'))).toBeNull();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  // Even a known email goes through the magic link (no shortcut):
  await page.getByPlaceholder('you@example.com').fill('test@example.com');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText(/sign-in link to test@example\.com/)).toBeVisible();
  await completeMagicLinkSignIn(page, 'test@example.com');
  await expect(page.getByRole('heading', { name: 'Sign in' })).toHaveCount(0);
  await expect.poll(async () => page.evaluate(() => localStorage.getItem('kata-session'))).toBe('test@example.com');
});

test('delete profile & data erases the user and returns to sign-in', async ({ page }) => {
  await completeOnboarding(page);
  await page.goto('/settings');
  await page.getByRole('button', { name: 'Delete profile & data' }).click();
  await page.getByRole('button', { name: 'Delete everything' }).click();
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await expect(page.locator('.login-profile')).toHaveCount(0);
  const remaining = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((res, rej) => { const r = indexedDB.open('kata'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    const rows = await new Promise<Array<{ email?: string }>>((res, rej) => { const r = db.transaction('profiles').objectStore('profiles').getAll(); r.onsuccess = () => res(r.result as Array<{ email?: string }>); r.onerror = () => rej(r.error); });
    db.close();
    return rows.filter((x) => x.email === 'test@example.com').length;
  });
  expect(remaining).toBe(0);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Primary' })).toHaveCount(0);
});

test('settings profile gender edit switches fit-test art to Lin', async ({ page }) => {
  await completeOnboarding(page);
  await page.goto('/settings');
  await page.getByRole('button', { name: /Female · Lin/ }).click();
  await page.getByRole('button', { name: 'Save profile' }).click();
  await waitProfile(page, 'female');
  await page.goto('/fit-test');
  await expect(page.getByRole('heading', { name: 'Scale' }).first()).toBeVisible();
  await expect(page.locator('.activity-media img').first()).toHaveAttribute('src', /measure-lin-scale/);
});
