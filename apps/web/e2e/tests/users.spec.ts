import { expect, test } from '@playwright/test';
import { completeMagicLinkSignIn, interceptAuthApi } from './simAuth';

// Multi-user full cycle on a shared device with dummy users Shao +
// Lin plus Jerry's legacy local profile (no email, id 'profile' —
// the pre-email shape). Real '@playwright/test' import: this spec
// owns its seed — two dummy profiles + the legacy profile + one
// legacy sentinel-stamped session — WITHOUT a cached session, so
// the sign-in gate decides. Prod-only profile design: the gate is
// sign-in ONLY (no local-profile tiles/shortcuts); every login is
// a magic link for that email, resolved to the account profile.
// Asserts: gate purity, magic-link login sticks, add-profile via
// gate, switch profile (logout + magic link as the other user),
// manual activity logging, and strict isolation (Jerry's legacy
// record never touched).

async function seedThreeUsers(page: import('@playwright/test').Page) {
  await page.addInitScript(() => {
    const stores = [
      'sessions', 'exerciseState', 'weights', 'trackSettings', 'avatarSettings',
      'avatarSnapshots', 'programs', 'plans', 'fitCheckIns', 'fitSettings',
      'dietSettings', 'mealTemplates', 'dietLogs', 'profiles',
      'fileHandles', 'avatarPhoto', 'dietPhoto', 'profilePhotos', 'mediaLinks'
    ];
    const req = indexedDB.open('kata', 10);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const n of stores) if (!db.objectStoreNames.contains(n)) db.createObjectStore(n, { keyPath: 'id' });
    };
    req.onsuccess = () => {
      const db = req.result;
      const ptx = db.transaction('profiles', 'readwrite');
      const ps = ptx.objectStore('profiles');
      ps.put({ id: 'u-9e0178c1', userId: 'u-9e0178c1', name: 'Shao', email: 'shao@kata.test', gender: 'male', ageYears: 30, heightCm: 178, createdAt: 0, updatedAt: 0 });
      ps.put({ id: 'u-de552d67', userId: 'u-de552d67', name: 'Lin', email: 'lin@kata.test', gender: 'female', ageYears: 28, heightCm: 165, createdAt: 0, updatedAt: 0 });
      ps.put({ id: 'profile', userId: 'local-jerry', name: 'Jerry', gender: 'male', ageYears: 42, heightCm: 175, createdAt: 0, updatedAt: 0 });
      const stx = db.transaction('sessions', 'readwrite');
      stx.objectStore('sessions').put({
        id: 'legacy-session', userId: 'local-jerry', createdAt: 0, updatedAt: 0,
        kind: 'daily108', day: '2026-12-30', startTs: Date.UTC(2026, 11, 30, 1, 0), endTs: Date.UTC(2026, 11, 30, 1, 1),
        pauses: [], timezone: 'Asia/Kolkata', elapsedSec: 60, title: 'Push-ups (legacy)',
        status: 'completed', exerciseId: 'push-ups', mode: 'planned', variant: 'Standard', actualSets: 1, actualReps: 10
      });
      ptx.oncomplete = () => { stx.oncomplete = () => db.close(); };
    };
  });
}

async function waitProfileEmail(page: import('@playwright/test').Page, email: string) {
  // The gate lifts synchronously on save; the IDB put lands async —
  // navigating away first would abort it. Poll until the row exists.
  await page.waitForFunction(
    async (em) => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const req = indexedDB.open('kata');
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      const rows = await new Promise<Array<{ email?: string }>>((resolve, reject) => {
        const req = db.transaction('profiles', 'readonly').objectStore('profiles').getAll();
        req.onsuccess = () => resolve(req.result as Array<{ email?: string }>);
        req.onerror = () => reject(req.error);
      });
      db.close();
      return rows.some((r) => r.email === em);
    },
    email
  );
}

async function loginAs(page: import('@playwright/test').Page, email: string) {
  // Prod-only login: always the magic-link flow for that email
  // (the gate has no local-profile shortcut to tap).
  await interceptAuthApi(page);
  await page.getByPlaceholder('you@example.com').fill(email);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText(`sign-in link to ${email}`)).toBeVisible();
  await completeMagicLinkSignIn(page, email);
  await expect(page.getByRole('heading', { name: 'Sign in' })).toHaveCount(0);
  // load() sets kata-session on the by-email path — poll for it
  // (the heading check above can pass during the loading state).
  await expect.poll(async () => page.evaluate(() => localStorage.getItem('kata-session')), { timeout: 10000 }).toBe(email);
}

async function logout(page: import('@playwright/test').Page) {
  await page.goto('/settings');
  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
}

async function addActivity(
  page: import('@playwright/test').Page,
  opts: { name: string; date: string; start: string; end?: string; duration?: string; hard?: boolean }
) {
  await page.goto('/history');
  await page.getByRole('button', { name: '+ Add activity' }).click();
  await page.getByLabel('Activity name').fill(opts.name);
  await page.getByLabel('Date').fill(opts.date);
  await page.getByLabel('Start time').fill(opts.start);
  if (opts.end) await page.getByLabel('End time').fill(opts.end);
  if (opts.duration) await page.getByLabel('Duration (minutes)').fill(opts.duration);
  if (opts.hard) await page.getByRole('button', { name: 'Hard' }).click();
  await page.getByRole('button', { name: 'Save activity' }).click();
  await expect(page.getByText(opts.name)).toBeVisible();
}

test('gate is sign-in only (no local profiles); magic-link login as Lin sticks', async ({ page }) => {
  await seedThreeUsers(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await expect(page.locator('.login-profile')).toHaveCount(0);
  await expect(page.getByText('shao@kata.test')).toHaveCount(0);
  await expect(page.getByText('lin@kata.test')).toHaveCount(0);
  await loginAs(page, 'lin@kata.test');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Sign in' })).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: 'Primary' })).toBeVisible();
});

test('add a third profile from the gate, then switch between users', async ({ page }) => {
  await seedThreeUsers(page);
  await interceptAuthApi(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await page.getByPlaceholder('you@example.com').fill('zaid@kata.test');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText(/sign-in link to zaid@kata\.test/)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Quick setup' })).toHaveCount(0);
  await completeMagicLinkSignIn(page, 'zaid@kata.test');
  await expect(page.getByRole('heading', { name: 'Quick setup' })).toBeVisible();
  await page.getByPlaceholder('Your name').fill('Zaid');
  await page.getByRole('button', { name: /Male · Shao/ }).click();
  await page.getByPlaceholder('Years').fill('25');
  await page.getByPlaceholder('e.g. 175').fill('180');
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Save & start' }).click();
  await expect(page.getByRole('heading', { name: 'Quick setup' })).toHaveCount(0);
  await waitProfileEmail(page, 'zaid@kata.test');
  expect(await page.evaluate(() => localStorage.getItem('kata-session'))).toBe('zaid@kata.test');
  await logout(page);
  await expect(page.locator('.login-profile')).toHaveCount(0);
  await loginAs(page, 'shao@kata.test');
});

test('manual activities stay with their user; legacy Jerry record untouched', async ({ page }) => {
  await seedThreeUsers(page);
  await page.goto('/');
  await loginAs(page, 'shao@kata.test');
  await addActivity(page, { name: 'Badminton (Shao test)', date: '2027-01-02', start: '08:00', end: '10:00', hard: true });
  await logout(page);
  await loginAs(page, 'lin@kata.test');
  await page.goto('/history');
  await expect(page.getByText('Badminton (Shao test)')).toHaveCount(0);
  await addActivity(page, { name: 'Yoga (Lin test)', date: '2027-01-02', start: '07:00', duration: '45' });
  await logout(page);
  await loginAs(page, 'shao@kata.test');
  await page.goto('/history');
  await expect(page.getByText('Badminton (Shao test)')).toBeVisible();
  await expect(page.getByText('Yoga (Lin test)')).toHaveCount(0);
  const audit = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((res, rej) => { const r = indexedDB.open('kata'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    const read = (store: string) =>
      new Promise<Array<{ userId: string; title?: string }>>((res, rej) => {
        const r = db.transaction(store, 'readonly').objectStore(store).getAll();
        r.onsuccess = () => res(r.result as Array<{ userId: string; title?: string }>);
        r.onerror = () => rej(r.error);
      });
    const sessions = await read('sessions');
    const profiles = await read('profiles');
    db.close();
    return {
      profiles: profiles.length,
      legacy: sessions.filter((s) => s.userId === 'local-jerry').map((s) => s.title),
      byUser: sessions.map((s) => `${s.userId}:${s.title}`)
    };
  });
  expect(audit.profiles).toBe(3);
  expect(audit.legacy).toEqual(['Push-ups (legacy)']);
  expect(audit.byUser).toContain('u-9e0178c1:Badminton (Shao test)');
  expect(audit.byUser).toContain('u-de552d67:Yoga (Lin test)');
});
