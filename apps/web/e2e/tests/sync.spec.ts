import { expect, test } from '@playwright/test';

// Cross-device sync proof: a fresh device (empty IndexedDB) with a
// Supabase session (magic-link return, same browser context) pulls
// profile + plan + tracking docs and lands in Today — no onboarding.
// The REST/auth endpoints are intercepted; no real project data is
// touched. The fake session lives in localStorage exactly where
// supabase-js stores it after a magic-link redirect.

const AUTH_USER_ID = '11111111-2222-4333-8444-555555555555';
const EMAIL = 'jerry@example.com';
const CANONICAL = 'u-c99f7656';
const PLAN_ID = 'c84b1f27-93a0-4d6e-b512-7e9a03d48c61';

const DESKTOP_DOCS = [
  {
    doc_key: 'profile',
    client_updated_at: new Date(2000).toISOString(),
    doc: {
      v: 1,
      updatedAt: 2000,
      data: {
        id: CANONICAL, userId: CANONICAL, name: 'Jerry', email: EMAIL,
        gender: 'male', ageYears: 42, heightCm: 178, createdAt: 1000, updatedAt: 2000
      }
    }
  },
  {
    doc_key: 'plan',
    client_updated_at: new Date(2000).toISOString(),
    doc: {
      v: 1,
      updatedAt: 2000,
      data: {
        plan: {
          id: PLAN_ID, name: 'My Plan',
          programIds: ['a17d4e90-5c62-4b3f-8d44-91e0c6f2b7a5', '6f3a9c2e-1b4d-4e8a-9c01-2d5f7a8b3e10'],
          entries: [
            { programId: 'a17d4e90-5c62-4b3f-8d44-91e0c6f2b7a5', role: 'foundation', startDate: '2027-01-01' },
            { programId: '6f3a9c2e-1b4d-4e8a-9c01-2d5f7a8b3e10', role: 'block', durationDays: 60, startDate: '2027-01-04', status: 'active' }
          ],
          userId: CANONICAL, createdAt: 0, updatedAt: 2000
        },
        programs: []
      }
    }
  },
  {
    doc_key: 'sessions',
    client_updated_at: new Date(2000).toISOString(),
    doc: {
      v: 1,
      updatedAt: 2000,
      data: [
        {
          id: 'sync-session-1', userId: CANONICAL, createdAt: 1000, updatedAt: 1500,
          kind: 'daily108', day: '2027-01-01', startTs: 1000, endTs: 601000, pauses: [],
          timezone: 'Asia/Kolkata', elapsedSec: 600, title: 'Push-ups', status: 'completed',
          exerciseId: 'push-ups', actualReps: 20, actualSets: 1, plannedReps: 20, plannedSets: 1
        }
      ]
    }
  }
];

test('fresh device pulls profile, plan and tracking after magic-link sign-in', async ({ page }) => {
  const pushes: Array<Array<{ doc_key: string; doc: { data: unknown } }>> = [];
  await page.addInitScript((authUserId) => {
    const session = {
      access_token: 'fake-access-token',
      refresh_token: 'fake-refresh-token',
      expires_in: 3600,
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      token_type: 'bearer',
      user: {
        id: authUserId,
        email: 'jerry@example.com',
        aud: 'authenticated',
        role: 'authenticated',
        app_metadata: { provider: 'email' },
        user_metadata: {},
        created_at: new Date().toISOString()
      }
    };
    try {
      for (const k of ['sb-twhnyjdswgpnrozmagkw-auth-token', 'sb-127-auth-token', 'sb-127.0.0.1-auth-token']) localStorage.setItem(k, JSON.stringify(session));
    } catch {}
  }, AUTH_USER_ID);
  await page.route('**/auth/v1/**', (route) => route.fulfill({ json: {} }));
  await page.route('**/auth/session', (route) => route.fulfill({ json: {} }));
  await page.route('**/api/content/**', async (route) => {
    const url = route.request().url();
    const json = (body: unknown, status = 200) =>
      route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (url.includes('/user_sync_docs')) {
      if (route.request().method() === 'POST') {
        pushes.push(JSON.parse(route.request().postData() ?? '[]'));
        return json({ data: [] });
      }
      return json({ data: DESKTOP_DOCS });
    }
    if (url.includes('/profiles')) {
      if (route.request().method() === 'POST') return json({ data: [] });
      return json({ data: [{ display_name: 'Jerry', gender: 'male', height_cm: 178, age_range: '35-44' }] });
    }
    return json({ data: [] });
  });

  await page.goto('/');

  // Lands in Today with the desktop plan — no onboarding gate.
  await expect(page.getByRole('button', { name: /Push-ups, 20 of 108/ })).toBeVisible();
  await expect(page.getByText('Who are you?')).toHaveCount(0);

  // Profile materialized locally under the canonical id.
  const profile = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((res, rej) => {
      const r = indexedDB.open('kata');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    const rows = await new Promise<Array<{ userId: string; email: string; name: string }>>((res, rej) => {
      const r = db.transaction('profiles').objectStore('profiles').getAll();
      r.onsuccess = () => res(r.result as Array<{ userId: string; email: string; name: string }>);
      r.onerror = () => rej(r.error);
    });
    db.close();
    return rows[0];
  });
  expect(profile).toMatchObject({ userId: CANONICAL, email: EMAIL, name: 'Jerry' });

  // Tracking merged into IndexedDB.
  const sessionCount = await page.evaluate(async (canonical) => {
    const db = await new Promise<IDBDatabase>((res, rej) => {
      const r = indexedDB.open('kata');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    const rows = await new Promise<Array<{ userId?: string }>>((res, rej) => {
      const r = db.transaction('sessions').objectStore('sessions').getAll();
      r.onsuccess = () => res(r.result as Array<{ userId?: string }>);
      r.onerror = () => rej(r.error);
    });
    db.close();
    return rows.filter((s) => s.userId === canonical).length;
  }, CANONICAL);
  expect(sessionCount).toBe(1);

  // Push-after-pull heals the remote docs (sessions round-trip).
  await expect.poll(() => pushes.length).toBeGreaterThan(0);
  const flat = pushes.flat();
  const sessionsDoc = flat.find((r) => r.doc_key === 'sessions');
  expect(Array.isArray(sessionsDoc?.doc.data) ? (sessionsDoc.doc.data as unknown[]).length : 0).toBe(1);
});

// --- Save-button sync reporting (DR-36) ---

async function setupSyncedPage(
  page: import('@playwright/test').Page,
  shouldFailPost: (n: number) => boolean,
  pushes: Array<Array<{ doc_key: string; doc: { data: unknown } }>>
) {
  let posts = 0;
  await page.addInitScript((authUserId) => {
    const session = {
      access_token: 'fake-access-token',
      refresh_token: 'fake-refresh-token',
      expires_in: 3600,
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      token_type: 'bearer',
      user: {
        id: authUserId, email: 'jerry@example.com', aud: 'authenticated', role: 'authenticated',
        app_metadata: { provider: 'email' }, user_metadata: {}, created_at: new Date().toISOString()
      }
    };
    try {
      for (const k of ['sb-twhnyjdswgpnrozmagkw-auth-token', 'sb-127-auth-token', 'sb-127.0.0.1-auth-token']) localStorage.setItem(k, JSON.stringify(session));
    } catch {}
  }, AUTH_USER_ID);
  await page.route('**/auth/v1/**', (route) => route.fulfill({ json: {} }));
  await page.route('**/auth/session', (route) => route.fulfill({ json: {} }));
  await page.route('**/api/content/**', async (route) => {
    const url = route.request().url();
    const json = (body: unknown, status = 200) =>
      route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (url.includes('/user_sync_docs')) {
      if (route.request().method() === 'POST') {
        posts++;
        if (shouldFailPost(posts)) return json({ error: { message: 'boom' } }, 500);
        pushes.push(JSON.parse(route.request().postData() ?? '[]'));
        return json({ data: [] });
      }
      return json({ data: DESKTOP_DOCS });
    }
    if (url.includes('/profiles')) {
      if (route.request().method() === 'POST') return json({ data: [] });
      return json({ data: [{ display_name: 'Jerry', gender: 'male', height_cm: 178, age_range: '35-44' }] });
    }
    return json({ data: [] });
  });
  await page.goto('/');
  await expect(page.getByRole('button', { name: /Push-ups, 20 of 108/ })).toBeVisible();
}

async function completeFitTestSave(page: import('@playwright/test').Page) {
  await page.goto('/fit-test');
  await expect(page.getByRole('heading', { name: 'Scale' }).first()).toBeVisible();
  await page.locator('input[type="number"]').first().fill('80');
  for (let i = 0; i < 40; i++) {
    const save = page.getByRole('button', { name: 'Save check-in' });
    if ((await save.count()) > 0) {
      await save.dispatchEvent('click');
      return;
    }
    await page.getByRole('button', { name: /^(Next|Done \/ skip ›)$/ }).first().dispatchEvent('click');
    await page.waitForTimeout(150);
  }
  throw new Error('Save check-in never appeared');
}

test('fit test Save retries remote push and reports synced', async ({ page }) => {
  const pushes: Array<Array<{ doc_key: string; doc: { data: unknown } }>> = [];
  await setupSyncedPage(page, (n) => n <= 3, pushes);
  await completeFitTestSave(page);
  await expect(page.getByText(/Saved and synced/)).toBeVisible({ timeout: 15000 });
  const fitDoc = pushes.flat().find((r) => r.doc_key === 'fitCheckIns');
  const data = fitDoc?.doc.data as Array<{ values: { weightKg?: number } }>;
  expect(Array.isArray(data) && data.some((c) => Math.abs((c.values.weightKg ?? 0) - 36.29) < 0.1)).toBe(true);
});

test('fit test Save reports sync failure but keeps the local record', async ({ page }) => {
  const pushes: Array<Array<{ doc_key: string; doc: { data: unknown } }>> = [];
  await setupSyncedPage(page, () => true, pushes);
  await completeFitTestSave(page);
  await expect(page.getByText(/sync failed/)).toBeVisible({ timeout: 20000 });
  const local = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((res, rej) => { const r = indexedDB.open('kata'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    const rows = await new Promise<Array<{ values?: { weightKg?: number } }>>((res, rej) => { const r = db.transaction('fitCheckIns').objectStore('fitCheckIns').getAll(); r.onsuccess = () => res(r.result as Array<{ values?: { weightKg?: number } }>); r.onerror = () => rej(r.error); });
    db.close();
    return rows;
  });
  expect(local.some((c) => Math.abs((c.values?.weightKg ?? 0) - 36.29) < 0.1)).toBe(true);
});
