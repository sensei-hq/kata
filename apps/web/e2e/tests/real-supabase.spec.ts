import { spawn, execFileSync, type ChildProcess } from 'node:child_process';
import { openSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';

// REAL local-Supabase verification (kata-local stack, no REST
// interception): a signed-in browser drives the actual UI and the
// test then asserts the records EXIST in Postgres under the auth
// user's id — the proof the simAuth sync.spec.ts cannot give (it
// only counts intercepted POSTs). Spawns its own Vite (port 5202)
// pointed at the local stack so the simAuth webServer on 5173 is
// untouched. NEVER skips: if the local stack is down the spec
// starts it (`supabase start`), and if it still cannot come up
// the run FAILS loudly — a skipped real check is how the Save
// bug hid behind the simAuth suite. Cleanup deletes the test
// user (cascade removes its sync docs).

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB = join(HERE, '..', '..');
const ROOT = join(HERE, '..', '..', '..');
const BASE = 'http://localhost:5202';
const EMAIL = 'fitsave@kata.local';
const PASS = 'fitsave-pass-123';
// Unique per run: gotrue rate-limits magic-link emails per
// address, and repeated suite runs would 429 a fixed address.
const MAGIC_EMAIL = `magiclink+${Date.now().toString(36)}@kata.local`;

let API = ''; let ANON = ''; let SERVICE = ''; let MAILPIT = '';
let vite: ChildProcess | null = null;
let authUserId = '';

function canonicalFor(email: string): string {
  // Same FNV-1a rule as lib/profile.ts userIdForEmail.
  const s = email.trim().toLowerCase();
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return `u-${h.toString(16).padStart(8, '0')}`;
}

async function sessionFor(): Promise<{ access_token: string; refresh_token?: string; user: { id: string; email: string } }> {
  const h = { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, 'Content-Type': 'application/json' };
  let r = await fetch(`${API}/auth/v1/admin/users`, { method: 'POST', headers: h, body: JSON.stringify({ email: EMAIL, password: PASS, email_confirm: true }) });
  let j = (await r.json().catch(() => ({}))) as { id?: string };
  if (!j.id) {
    const list = (await (await fetch(`${API}/auth/v1/admin/users`, { headers: h })).json().catch(() => ({}))) as { users?: Array<{ id: string; email: string }> };
    j = list.users?.find((u) => u.email === EMAIL) ?? {};
  }
  if (!j.id) throw new Error('admin create failed');
  authUserId = j.id;
  await fetch(`${API}/auth/v1/admin/users/${j.id}`, { method: 'PUT', headers: h, body: JSON.stringify({ email_confirm: true, password: PASS }) });
  r = await fetch(`${API}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { apikey: ANON, 'Content-Type': 'application/json' }, body: JSON.stringify({ email: EMAIL, password: PASS }) });
  const tok = (await r.json()) as { access_token?: string; refresh_token?: string; user: { id: string; email: string } };
  if (!tok.access_token) throw new Error(`signin failed: ${JSON.stringify(tok).slice(0, 200)}`);
  return tok as never;
}

async function docData(uid: string, key: string): Promise<Array<Record<string, unknown>> | null> {
  const h = { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, 'Accept-Profile': 'content', 'Content-Profile': 'content' };
  const r = await fetch(`${API}/rest/v1/user_sync_docs?user_id=eq.${uid}&doc_key=eq.${key}&select=doc`, { headers: h });
  const rows = (await r.json().catch(() => [])) as Array<{ doc?: { data?: unknown } }>;
  const data = Array.isArray(rows) ? rows[0]?.doc?.data : null;
  return Array.isArray(data) ? (data as Array<Record<string, unknown>>) : null;
}

async function findUserIdByEmail(email: string): Promise<string> {
  const h = { apikey: SERVICE, Authorization: `Bearer ${SERVICE}` };
  const list = (await (await fetch(`${API}/auth/v1/admin/users`, { headers: h })).json().catch(() => ({}))) as { users?: Array<{ id: string; email: string }> };
  return list.users?.find((x) => x.email === email)?.id ?? '';
}

async function deleteUserByEmail(email: string) {
  const h = { apikey: SERVICE, Authorization: `Bearer ${SERVICE}` };
  const list = (await (await fetch(`${API}/auth/v1/admin/users`, { headers: h })).json().catch(() => ({}))) as { users?: Array<{ id: string; email: string }> };
  const u = list.users?.find((x) => x.email === email);
  if (u) await fetch(`${API}/auth/v1/admin/users/${u.id}`, { method: 'DELETE', headers: h }).catch(() => {});
}

async function mailpitIds(email: string): Promise<Set<string>> {
  const j = (await (await fetch(`${MAILPIT}/api/v1/messages`)).json().catch(() => ({}))) as { messages?: Array<{ ID: string; To?: Array<{ Address: string }> }> };
  return new Set((j.messages ?? []).filter((m) => m.To?.some((t) => t.Address === email)).map((m) => m.ID));
}

async function mailpitNewLink(email: string, exclude: Set<string>): Promise<string> {
  const j = (await (await fetch(`${MAILPIT}/api/v1/messages`)).json().catch(() => ({}))) as { messages?: Array<{ ID: string; To?: Array<{ Address: string }> }> };
  const m = (j.messages ?? []).find((x) => x.To?.some((t) => t.Address === email) && !exclude.has(x.ID));
  if (!m) return '';
  const detail = (await (await fetch(`${MAILPIT}/api/v1/message/${m.ID}`)).json().catch(() => ({}))) as { HTML?: string; Html?: string; Text?: string };
  const body = String(detail.HTML ?? detail.Html ?? detail.Text ?? '');
  const hrefs = [...body.matchAll(/href="([^"]+)"/g)].map((x) => x[1].replace(/&amp;/g, '&'));
  const plain = [...body.matchAll(/https?:\/\/[^\s"'<]+/g)].map((x) => x[0]);
  return [...hrefs, ...plain].find((h) => h.includes('56421') || h.includes('token')) ?? '';
}

async function injectSession(page: Page, tok: { access_token: string; refresh_token?: string; user: unknown }) {
  await page.addInitScript((s) => {
    const payload = JSON.stringify({
      access_token: s.access_token, refresh_token: s.refresh_token ?? '',
      expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600,
      token_type: 'bearer', user: s.user,
    });
    for (const k of ['sb-127-auth-token', 'sb-127.0.0.1-auth-token']) {
      try { localStorage.setItem(k, payload); } catch { /* private mode */ }
    }
  }, tok);
}

async function onboard(page: Page) {
  await page.getByRole('heading', { name: 'Quick setup' }).waitFor({ timeout: 20000 });
  await page.getByPlaceholder('Your name').fill('Shao');
  await page.getByRole('button', { name: /Male · Shao/ }).click();
  await page.getByPlaceholder('Years').fill('35');
  await page.getByPlaceholder('e.g. 175').fill('175');
  for (let i = 0; i < 4; i++) { await page.getByRole('button', { name: 'Continue' }).click(); await page.waitForTimeout(200); }
  await page.getByRole('button', { name: 'Save & start' }).click();
  const skip = page.getByRole('button', { name: 'Skip for now' });
  if ((await skip.count()) > 0) await skip.first().click();
  await page.getByRole('navigation', { name: 'Primary' }).waitFor({ timeout: 20000 });
}

// Clicking Start before app load settles can lose the ready
// countdown to the view guard (observed under heavy machine load):
// retry until the on-screen countdown actually advances past 10.
// Submit the gate email and wait for the waiting state. Two
// transient failures are expected and retried (bounded): the OTP
// 429s (per-IP sign-in limiter — cleared by local config) and
// gotrue's 60s per-address resend cooldown ("you can only request
// this after N seconds") when one test requests several links for
// the same address. Spacing 0s/12s/30s crosses the cooldown window.
async function submitMagicLink(page: Page, email: string) {
  const input = page.getByPlaceholder('you@example.com');
  const gaps = [12_000, 30_000];
  for (let attempt = 0; attempt < 3; attempt++) {
    if ((await input.inputValue().catch(() => '')) !== email) await input.fill(email);
    await page.getByRole('button', { name: 'Continue' }).click();
    try {
      await expect(page.getByText(`sign-in link to ${email}`)).toBeVisible({ timeout: 8000 });
      return;
    } catch { /* 429/cooldown — resubmit after the gap */ }
    if (attempt < gaps.length) await page.waitForTimeout(gaps[attempt]);
  }
  throw new Error(`magic-link waiting state never appeared for ${email}`);
}

async function startBout(page: Page) {
  const start = page.getByRole('button', { name: 'Start', exact: true });
  const count = page.locator('.start-count').first();
  for (let attempt = 0; attempt < 4; attempt++) {
    await start.click();
    try {
      await expect.poll(async () => ((await count.textContent().catch(() => '')) ?? '').trim(), { timeout: 4000 }).not.toBe('10');
      return;
    } catch { /* countdown cancelled — click again */ }
  }
  throw new Error('ready countdown never advanced');
}

test.describe('real local supabase record existence', () => {
  test.setTimeout(240_000);

  test.beforeAll(async () => {
    const readStatus = () => {
      const out = execFileSync('supabase', ['status', '--output', 'json'], { cwd: ROOT, encoding: 'utf8' });
      return JSON.parse(out) as { API_URL?: string; ANON_KEY?: string; SERVICE_ROLE_KEY?: string; MAILPIT_URL?: string };
    };
    const apiUp = async () => {
      if (!API || !ANON) return false;
      const probe = await fetch(`${API}/rest/v1/`, { headers: { apikey: ANON } }).catch(() => null);
      return probe !== null;
    };
    try {
      const st = readStatus();
      API = st.API_URL ?? ''; ANON = st.ANON_KEY ?? ''; SERVICE = st.SERVICE_ROLE_KEY ?? ''; MAILPIT = st.MAILPIT_URL ?? '';
    } catch { /* status fails when the stack is down — start it below */ }
    if (!(await apiUp())) {
      const starter = spawn('supabase', ['start'], { cwd: ROOT, stdio: 'ignore' });
      const deadline = Date.now() + 150_000;
      while (Date.now() < deadline && !starter.killed) {
        try {
          const st = readStatus();
          API = st.API_URL ?? ''; ANON = st.ANON_KEY ?? ''; SERVICE = st.SERVICE_ROLE_KEY ?? ''; MAILPIT = st.MAILPIT_URL ?? '';
        } catch { /* still booting */ }
        if (await apiUp()) break;
        await new Promise((s) => setTimeout(s, 3000));
      }
    }
    if (!API || !ANON || !SERVICE || !(await apiUp())) {
      throw new Error('kata-local supabase unavailable after `supabase start` — real verification does not skip; run `supabase start` in the repo root and rerun');
    }
    await ensureVite();
  });

  // The spawned Vite can die mid-run under heavy machine load
  // (observed: HMR websocket refused, page JS frozen, OTP never
  // sent). Log its output and respawn when a health check fails —
  // a dead dev server must fail loudly with its log, not hang tests.
  async function ensureVite() {
    try { const r = await fetch(BASE); if (r.ok) return; } catch { /* down — respawn */ }
    vite?.kill('SIGTERM');
    const logFd = openSync(join(process.env.TMPDIR ?? '/tmp', 'kata-real-vite.log'), 'a');
    vite = spawn('bunx', ['vite', 'dev', '--port', '5202', '--strictPort'], {
      cwd: WEB,
      env: { ...process.env, VITE_SUPABASE_URL: API, VITE_SUPABASE_ANON_KEY: ANON, PUBLIC_SUPABASE_URL: API, PUBLIC_SUPABASE_ANON_KEY: ANON },
      stdio: ['ignore', logFd, logFd],
    });
    for (let i = 0; i < 90; i++) {
      try { const r = await fetch(BASE); if (r.ok) return; } catch { /* booting */ }
      await new Promise((s) => setTimeout(s, 500));
    }
    throw new Error(`vite on 5202 did not come up (see ${join(process.env.TMPDIR ?? '/tmp', 'kata-real-vite.log')})`);
  }

  test.afterAll(async () => {
    vite?.kill('SIGTERM');
    if (SERVICE) await deleteUserByEmail(MAGIC_EMAIL).catch(() => {});
    if (authUserId && SERVICE) {
      await fetch(`${API}/auth/v1/admin/users/${authUserId}`, {
        method: 'DELETE',
        headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}` },
      }).catch(() => {});
    }
  });

  test('Fit Test Save + activity bout write records under the auth user; empty client cannot overwrite them', async ({ browser }) => {
    await ensureVite();
    const tok = await sessionFor();
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 850 } });
    const page = await ctx.newPage();
    await injectSession(page, tok);
    await page.goto(BASE + '/');
    await onboard(page);

    // The nav pill must show the boot push landed (signed-in synced
    // state) — the glanceable proof uploads are live, not local-only.
    await expect.poll(async () => ((await page.locator('.sync-pill:visible').first().textContent().catch(() => '')) ?? '').trim(), { timeout: 25000 }).toMatch(/^Synced /);
    await page.mouse.move(640, 400);
    await page.screenshot({ path: join(process.env.TMPDIR ?? '/tmp', 'kata-sync-pill-synced.png') });

    // Fit Test: enter a weight, walk to Review, press Save.
    await page.goto(BASE + '/fit-test');
    await expect(page.getByRole('heading', { name: 'Scale' }).first()).toBeVisible();
    await page.locator('input[type="number"]').first().fill('80');
    for (let i = 0; i < 40; i++) {
      const save = page.getByRole('button', { name: 'Save check-in' });
      if ((await save.count()) > 0) {
        // Dispatch can be lost under load: verify the overview
        // appears, else dispatch again (bounded).
        for (let attempt = 0; attempt < 5; attempt++) {
          await save.dispatchEvent('click');
          try {
            await expect(page.getByText(/Last check-in|Saved and synced|sync failed/).first()).toBeVisible({ timeout: 3000 });
            break;
          } catch { /* lost dispatch — retry */ }
        }
        break;
      }
      await page.getByRole('button', { name: /^(Next|Done \/ skip ›)$/ }).first().dispatchEvent('click');
      await page.waitForTimeout(150);
    }
    await expect(page.getByText(/Saved and synced/)).toBeVisible({ timeout: 25000 });
    // Local persist first (the split that matters when remote is empty).
    const localFits = await page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((res, rej) => { const r = indexedDB.open('kata'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
      const rows = await new Promise<Array<Record<string, unknown>>>((res, rej) => { const rq = db.transaction('fitCheckIns').objectStore('fitCheckIns').getAll(); rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error); });
      db.close();
      return rows.length;
    });
    expect(localFits).toBeGreaterThanOrEqual(1);

    // The record must EXIST in Postgres under the auth user id.
    await expect.poll(async () => (await docData(authUserId, 'fitCheckIns'))?.length ?? 0, { timeout: 20000 }).toBeGreaterThanOrEqual(1);
    const fits = await docData(authUserId, 'fitCheckIns');
    const fit = fits?.[0] as { userId?: string; values?: { weightKg?: number } };
    expect(Math.abs((fit?.values?.weightKg ?? 0) - 36.29)).toBeLessThan(0.1); // 80 lb canonical kg
    expect(fit?.userId).toBe(canonicalFor(EMAIL));

    // Activity: one lunges bout (real 10s ready countdown), correct to 3.
    const day = new Date().toISOString().slice(0, 10);
    await page.goto(`${BASE}/activity?date=${day}&exercise=lunges&from=/`);
    await expect(page.getByRole('heading', { name: 'Lunges' })).toBeVisible();
    await startBout(page);
    await expect(page.getByRole('button', { name: 'Stop', exact: true })).toBeVisible({ timeout: 25000 });
    await page.getByRole('button', { name: 'Stop', exact: true }).click();
    for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'More reps' }).click();
    await page.getByRole('button', { name: 'Repeat — another set' }).click();
    await expect(page.getByRole('button', { name: 'Stop', exact: true })).toBeVisible({ timeout: 25000 });
    await page.getByRole('button', { name: 'Stop', exact: true }).click();
    await page.getByRole('button', { name: 'Done', exact: true }).click();

    await expect.poll(async () => (await docData(authUserId, 'sessions'))?.length ?? 0, { timeout: 25000 }).toBeGreaterThanOrEqual(1);
    const sessions = await docData(authUserId, 'sessions');
    const bout = sessions?.find((s) => s.actualReps === 3) as { userId?: string } | undefined;
    expect(bout, 'sessions doc should contain the 3-rep lunges bout').toBeTruthy();
    expect(bout?.userId).toBe(canonicalFor(EMAIL));

    // Phase D: kavach /api contract — the browser session cookie
    // authorizes data reads (200 + rows), a cookieless context gets
    // 401. This is the DR-42 transport proof: sync now rides kavach,
    // not direct PostgREST.
    {
      const ok = await page.request.get(`${BASE}/api/content/user_sync_docs?user_id=eq.${authUserId}`);
      expect(ok.status(), 'authed /api GET').toBe(200);
      const body = (await ok.json()) as { data?: Array<{ doc_key: string }> };
      expect(body.data?.some((r) => r.doc_key === 'fitCheckIns'), '/api returns the stored docs').toBe(true);
      const anonCtx = await browser.newContext();
      const denied = await anonCtx.request.get(`${BASE}/api/content/user_sync_docs?user_id=eq.${authUserId}`);
      expect(denied.status(), 'unauthenticated /api GET').toBe(401);
      await anonCtx.close();
    }

    // Phase C: the signed-out cached entry (profile on screen, no
    // live session — the state that silently paused uploads). A
    // second page in the SAME context shares storage but gets no
    // injected session; clear the sb tokens (session expiry) and
    // reload at phone width: the pill must say local-only, on the
    // mobile placement above the tab bar.
    {
      const page2 = await ctx.newPage();
      await page2.goto(BASE + '/');
      await page2.evaluate(() => {
        for (const k of Object.keys(localStorage)) if (/^sb-.*-auth-token/.test(k)) localStorage.removeItem(k);
      });
      await page2.setViewportSize({ width: 390, height: 844 });
      await page2.goto(BASE + '/');
      await expect.poll(async () => ((await page2.locator('.sync-pill:visible').first().textContent().catch(() => '')) ?? '').trim(), { timeout: 25000 }).toContain('Local only');
      await page2.screenshot({ path: join(process.env.TMPDIR ?? '/tmp', 'kata-sync-pill-local-only.png') });
      await page2.close();
    }
    await ctx.close();

    // Phase B: a fresh EMPTY client (same auth user, remote fetch
    // blocked) must not overwrite the stored records with [].
    const before = await docData(authUserId, 'fitCheckIns');
    expect(before?.length ?? 0).toBeGreaterThanOrEqual(1);
    {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 850 } });
    const page = await ctx.newPage();
    const posts: Array<{ keys: string[]; fitLen: number | string }> = [];
    await injectSession(page, tok);
    // First visit unblocked: app-created DB, boot pull applies the
    // remote profile (no onboarding) — a real returning device.
    await page.goto(BASE + '/');
    await page.getByRole('navigation', { name: 'Primary' }).waitFor({ timeout: 25000 });
    await expect(page.getByRole('heading', { name: 'Quick setup' })).toHaveCount(0);
    // Simulate the vulnerable device state: profile cached (so the
    // boot push runs) but tracking stores still empty (records not
    // yet pulled on this device).
    await page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((res, rej) => { const r = indexedDB.open('kata'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
      await Promise.all(['fitCheckIns', 'sessions', 'weights', 'exerciseState'].map((s) => new Promise<void>((res, rej) => {
        const rq = db.transaction(s, 'readwrite').objectStore(s).clear();
        rq.onsuccess = () => res(); rq.onerror = () => rej(rq.error);
      })));
      db.close();
    });
    // Reload with the remote fetch blocked: pull fails, and the
    // boot push that follows must not overwrite stored records.
    await page.route('**/api/content/user_sync_docs*', (route) => {
      if (route.request().method() === 'GET') return route.abort();
      if (route.request().method() === 'POST') {
        try {
          const body = JSON.parse(route.request().postData() ?? '[]') as Array<{ doc_key: string; doc: { data?: unknown } }>;
          const fit = body.find((r) => r.doc_key === 'fitCheckIns');
          posts.push({ keys: body.map((r) => r.doc_key), fitLen: Array.isArray(fit?.doc?.data) ? fit.doc.data.length : String(fit?.doc?.data) });
        } catch { posts.push({ keys: ['<unparseable>'], fitLen: -1 }); }
      }
      return route.continue();
    });
    await page.goto(BASE + '/');
    await page.getByRole('navigation', { name: 'Primary' }).waitFor({ timeout: 25000 });
    // Boot pull (blocked — the client retries for ~7s before
    // failing) then the debounced boot push: wait for its POST.
    await expect.poll(() => posts.length, { timeout: 40000 }).toBeGreaterThanOrEqual(1);
    // No upsert may carry an empty fitCheckIns doc, and the stored
    // records must still be there afterwards.
    expect(posts.filter((p) => p.fitLen === 0)).toEqual([]);
    await expect.poll(async () => (await docData(authUserId, 'fitCheckIns'))?.length ?? 0, { timeout: 10000 }).toBeGreaterThanOrEqual(1);
    await expect.poll(async () => (await docData(authUserId, 'sessions'))?.length ?? 0, { timeout: 10000 }).toBeGreaterThanOrEqual(1);
    await ctx.close();
    }
  });

  // The exact first-run/re-login journey, against real local auth +
  // mailpit (no interception): signed-out gate shows sign-in ONLY;
  // submitting an email shows only the waiting message; clicking
  // the mailed link lands post-auth — first time into onboarding
  // (name+gender), after logout back into the app (next step),
  // never through setup again.
  test('magic link: first sign-in onboards once; re-login lands in Today', async ({ browser }) => {
    await ensureVite();
    await deleteUserByEmail(MAGIC_EMAIL).catch(() => {});
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 850 } });
    const page = await ctx.newPage();
    await page.goto(BASE + '/');
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Primary' })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Quick setup' })).toHaveCount(0);

    const seen1 = await mailpitIds(MAGIC_EMAIL);
    await submitMagicLink(page, MAGIC_EMAIL);
    await expect(page.getByRole('heading', { name: 'Quick setup' })).toHaveCount(0);
    await expect(page.getByPlaceholder('Your name')).toHaveCount(0);
    await expect(page.getByRole('navigation', { name: 'Primary' })).toHaveCount(0);

    let link = '';
    await expect.poll(async () => { link = await mailpitNewLink(MAGIC_EMAIL, seen1); return link; }, { timeout: 30000 }).toBeTruthy();
    await page.goto(link);
    // First time: post-auth onboarding, exactly once.
    await expect(page.getByRole('heading', { name: 'Quick setup' })).toBeVisible({ timeout: 25000 });
    await onboard(page);

    // Logout returns to the gate. Same-device re-login still goes
    // through the magic link (no local-profile shortcut exists):
    // request, click the mailed link, land in the app — next step.
    await page.goto(BASE + '/settings');
    await page.getByRole('button', { name: 'Log out' }).click();
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole('navigation', { name: 'Primary' })).toHaveCount(0);
    await expect(page.locator('.login-profile')).toHaveCount(0);
    await ensureVite();
    const seenSame = await mailpitIds(MAGIC_EMAIL);
    await submitMagicLink(page, MAGIC_EMAIL);
    await expect.poll(async () => { link = await mailpitNewLink(MAGIC_EMAIL, seenSame); return link; }, { timeout: 30000 }).toBeTruthy();
    await page.goto(link);
    await expect(page.getByRole('navigation', { name: 'Primary' })).toBeVisible({ timeout: 25000 });
    await expect(page.getByRole('heading', { name: 'Quick setup' })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Sign in' })).toHaveCount(0);
    // The profile doc must exist remotely by now (ctx2 pull below
    // depends on it) — poll because the landing push is debounced.
    const magicUid = await findUserIdByEmail(MAGIC_EMAIL);
    expect(magicUid, 'magic user should exist in auth.users').toBeTruthy();
    await expect.poll(async () => {
      const h = { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, 'Accept-Profile': 'content' };
      const r = await fetch(`${API}/rest/v1/user_sync_docs?user_id=eq.${magicUid}&doc_key=eq.profile&select=doc_key`, { headers: h });
      const rows = (await r.json().catch(() => [])) as unknown[];
      return Array.isArray(rows) ? rows.length : 0;
    }, { timeout: 20000 }).toBeGreaterThanOrEqual(1);
    await ctx.close();

    // Fresh-device re-login (empty IndexedDB): magic link again,
    // and the landing pulls the profile — Today, never setup.
    await ensureVite();
    const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 850 } });
    const page2 = await ctx2.newPage();
    await page2.goto(BASE + '/');
    await expect(page2.getByRole('heading', { name: 'Sign in' })).toBeVisible();
    await expect(page2.locator('.login-profile')).toHaveCount(0);
    const seen2 = await mailpitIds(MAGIC_EMAIL);
    await submitMagicLink(page2, MAGIC_EMAIL);
    await expect.poll(async () => { link = await mailpitNewLink(MAGIC_EMAIL, seen2); return link; }, { timeout: 30000 }).toBeTruthy();
    await page2.goto(link);
    await expect(page2.getByRole('navigation', { name: 'Primary' })).toBeVisible({ timeout: 25000 });
    await expect(page2.getByRole('heading', { name: 'Quick setup' })).toHaveCount(0);
    await expect(page2.getByRole('heading', { name: 'Sign in' })).toHaveCount(0);
    await ctx2.close();
  });
});
