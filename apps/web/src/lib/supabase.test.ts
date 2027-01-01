import { describe, expect, it, vi } from 'vitest';
import { waitForAuthUser } from './supabase';
import type { SupabaseClient } from '@supabase/supabase-js';

type FakeUser = { id: string; email: string };

function fakeClient(opts: { eventUser: FakeUser | null; getUserUser?: FakeUser | null; fireEvent?: boolean }) {
  const sub = { unsubscribe: vi.fn() };
  const client = {
    auth: {
      onAuthStateChange: (cb: (event: string, session: { user: FakeUser } | null) => void) => {
        if (opts.fireEvent !== false) {
          queueMicrotask(() => cb('INITIAL_SESSION', opts.eventUser ? { user: opts.eventUser } : null));
        }
        return { data: { subscription: sub } };
      },
      getUser: async () => ({ data: { user: opts.getUserUser ?? null } })
    }
  };
  return { client: client as unknown as SupabaseClient, sub };
}

describe('waitForAuthUser', () => {
  it('resolves the user from the auth event even when getUser races ahead of URL parsing', async () => {
    const user = { id: 'uuid-1', email: 'jerry.thomas.in@icloud.com' };
    const { client } = fakeClient({ eventUser: user, getUserUser: null });
    await expect(waitForAuthUser(200, client)).resolves.toEqual(user);
  });
  it('resolves null when the event reports no session', async () => {
    const { client } = fakeClient({ eventUser: null });
    await expect(waitForAuthUser(200, client)).resolves.toBeNull();
  });
  it('times out to null when no auth event arrives', async () => {
    const { client } = fakeClient({ eventUser: null, fireEvent: false });
    await expect(waitForAuthUser(20, client)).resolves.toBeNull();
  });
});
