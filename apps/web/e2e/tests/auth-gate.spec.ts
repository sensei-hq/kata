import { expect, test } from '@playwright/test';
import { completeMagicLinkSignIn, interceptAuthApi, seedAuthSession } from './simAuth';

// Auth gate (real first run — imports '@playwright/test' directly
// so no fixtures seed a session): signed out means sign-in ONLY.
// No nav chrome and no app views on any route; requesting a magic
// link shows a waiting state, never the setup form; onboarding
// appears only once sign-in completed with no profile anywhere;
// a returning user on a fresh device lands in Today, not setup.

test('fresh device: sign-in only, no nav chrome', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Primary' })).toHaveCount(0);
  await expect(page.locator('nav.tabs')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Quick setup' })).toHaveCount(0);
});

test('deep links while signed out render the gate, not the route', async ({ page }) => {
  for (const path of ['/settings', '/week', '/library']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Primary' })).toHaveCount(0);
    await expect(page.locator('nav.tabs')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Log out' })).toHaveCount(0);
  }
});

test('magic link requested: waiting state, no setup form, no nav', async ({ page }) => {
  await interceptAuthApi(page);
  await page.goto('/');
  await page.getByPlaceholder('you@example.com').fill('new@kata.test');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText(/sign-in link to new@kata\.test/)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Quick setup' })).toHaveCount(0);
  await expect(page.getByPlaceholder('Your name')).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: 'Primary' })).toHaveCount(0);
  await expect(page.locator('nav.tabs')).toHaveCount(0);
});

test('sign-in completes with no profile anywhere: onboarding once, post-auth', async ({ page }) => {
  await interceptAuthApi(page);
  await page.goto('/');
  await page.getByPlaceholder('you@example.com').fill('new@kata.test');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText(/sign-in link to new@kata\.test/)).toBeVisible();
  await completeMagicLinkSignIn(page, 'new@kata.test');
  await expect(page.getByRole('heading', { name: 'Quick setup' })).toBeVisible();
  await expect(page.getByPlaceholder('you@example.com')).toHaveValue('new@kata.test');
  await expect(page.getByRole('navigation', { name: 'Primary' })).toHaveCount(0);
});

test('returning user on a fresh device lands in Today, never setup', async ({ page }) => {
  const email = 'jerry.thomas.in@icloud.com';
  const syncDocs = [
    {
      doc_key: 'profile',
      doc: {
        v: 1,
        updatedAt: 1000,
        data: {
          id: 'u-x', userId: 'u-x', name: 'Jerry', email,
          gender: 'male', ageYears: 42, heightCm: 175, createdAt: 0, updatedAt: 1000
        }
      },
      client_updated_at: new Date(1000).toISOString()
    }
  ];
  await interceptAuthApi(page, { syncDocs });
  await seedAuthSession(page, email);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Sign in' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Quick setup' })).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: 'Primary' })).toBeVisible();
});
