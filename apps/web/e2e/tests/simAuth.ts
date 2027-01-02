import type { Page } from '@playwright/test';

// Simulated Supabase auth for e2e: the dev server inherits Supabase
// env from apps/web/.env, so interceptAuthApi catches every
// auth/data call (nothing reaches a real project) and
// seedAuthSession plants a fake sb-…-auth-token session — opening
// the magic link, simulated. Since the kavach migration (DR-42 S1)
// the app talks to the kavach client (adapter = supabase-js under
// the hood) and same-origin /api data routes, so the harness mocks
// those surfaces too: /api/content/** envelopes, the /auth/session
// cookie-sync POST, and /api/account. Session storage keys are
// planted for every supabase-js URL shape in play (hosted ref +
// local 127.0.0.1 spellings) so whichever client config the dev
// server picked up sees the session. Record-existence proof is
// NOT this harness's job — real-supabase.spec.ts owns that (DR-40).

const SB_KEYS = [
  'sb-twhnyjdswgpnrozmagkw-auth-token',
  'sb-127-auth-token',
  'sb-127.0.0.1-auth-token'
];

export async function interceptAuthApi(
  page: Page,
  opts: { syncDocs?: unknown[]; profileRows?: unknown[] } = {}
): Promise<void> {
  await page.route('**/auth/v1/**', (route) => route.fulfill({ json: {} }));
  await page.route('**/rest/v1/**', (route) => {
    const url = route.request().url();
    if (url.includes('user_sync_docs')) return route.fulfill({ json: opts.syncDocs ?? [] });
    return route.fulfill({ json: [] });
  });
  // Kavach session-cookie sync (client → server handle): ack so the
  // client considers the session synced; /api calls below are mocked
  // regardless of cookie state.
  await page.route('**/auth/session', (route) => route.fulfill({ json: {} }));
  await page.route('**/api/account', (route) => route.fulfill({ json: {} }));
  await page.route('**/api/content/**', (route) => {
    const url = route.request().url();
    if (url.includes('/user_sync_docs')) {
      return route.fulfill({ json: { data: opts.syncDocs ?? [] } });
    }
    if (url.includes('/profiles')) {
      return route.fulfill({ json: { data: opts.profileRows ?? [] } });
    }
    return route.fulfill({ json: { data: [] } });
  });
  await page.route('**/api/metadata/**', (route) => route.fulfill({ json: { data: [] } }));
}

export async function seedAuthSession(page: Page, email: string): Promise<void> {
  await page.addInitScript(
    ([keys, em]) => {
      const session = {
        access_token: 'e2e-token',
        refresh_token: 'e2e-refresh',
        token_type: 'bearer',
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        user: { id: 'e2e-auth-user', email: em, aud: 'authenticated', role: 'authenticated' }
      };
      for (const key of keys) {
        try {
          localStorage.setItem(key, JSON.stringify(session));
        } catch { /* private mode */ }
      }
    },
    [SB_KEYS, email] as const
  );
}

/** Simulate opening the magic link in this tab: plant the session
 * supabase-js would store from the redirect, then reload so boot
 * resolves the auth user. Plants via evaluate (once), NOT an init
 * script — an init script would re-plant it after a real sign-out
 * cleared storage, resurrecting the session on reload. */
export async function completeMagicLinkSignIn(page: Page, email: string): Promise<void> {
  await page.evaluate(
    ([keys, em]) => {
      const session = {
        access_token: 'e2e-token',
        refresh_token: 'e2e-refresh',
        token_type: 'bearer',
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        user: { id: 'e2e-auth-user', email: em, aud: 'authenticated', role: 'authenticated' }
      };
      for (const key of keys) {
        try {
          localStorage.setItem(key, JSON.stringify(session));
        } catch { /* private mode */ }
      }
    },
    [SB_KEYS, email] as const
  );
  await page.reload();
}
