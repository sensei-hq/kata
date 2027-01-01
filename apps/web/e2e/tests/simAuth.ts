import type { Page } from '@playwright/test';

// Simulated Supabase auth for e2e: the dev server inherits the
// hosted project URL from apps/web/.env, so interceptAuthApi
// catches every auth/REST call (nothing reaches the real project)
// and seedAuthSession plants a fake sb-…-auth-token session —
// opening the magic link, simulated. The project ref in the
// storage key matches the .env project the server was started with.

const SB_KEY = 'sb-twhnyjdswgpnrozmagkw-auth-token';

export async function interceptAuthApi(
  page: Page,
  opts: { syncDocs?: unknown[] } = {}
): Promise<void> {
  await page.route('**/auth/v1/**', (route) => route.fulfill({ json: {} }));
  await page.route('**/rest/v1/**', (route) => {
    const url = route.request().url();
    if (url.includes('user_sync_docs')) return route.fulfill({ json: opts.syncDocs ?? [] });
    return route.fulfill({ json: [] });
  });
}

export async function seedAuthSession(page: Page, email: string): Promise<void> {
  await page.addInitScript(
    ([key, em]) => {
      const session = {
        access_token: 'e2e-token',
        refresh_token: 'e2e-refresh',
        token_type: 'bearer',
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        user: { id: 'e2e-auth-user', email: em, aud: 'authenticated', role: 'authenticated' }
      };
      try {
        localStorage.setItem(key, JSON.stringify(session));
      } catch { /* private mode */ }
    },
    [SB_KEY, email] as const
  );
}

/** Simulate opening the magic link in this tab: plant the session
 * supabase-js would store from the redirect, then reload so boot
 * resolves the auth user. Plants via evaluate (once), NOT an init
 * script — an init script would re-plant it after a real sign-out
 * cleared storage, resurrecting the session on reload. */
export async function completeMagicLinkSignIn(page: Page, email: string): Promise<void> {
  await page.evaluate(
    ([key, em]) => {
      const session = {
        access_token: 'e2e-token',
        refresh_token: 'e2e-refresh',
        token_type: 'bearer',
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        user: { id: 'e2e-auth-user', email: em, aud: 'authenticated', role: 'authenticated' }
      };
      try {
        localStorage.setItem(key, JSON.stringify(session));
      } catch { /* private mode */ }
    },
    [SB_KEY, email] as const
  );
  await page.reload();
}
