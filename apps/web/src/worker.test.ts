import { afterEach, describe, expect, it, vi } from 'vitest';
import worker from './worker';

// Account deletion: DELETE /api/account verifies the caller's
// Supabase JWT against /auth/v1/user, then deletes that same user
// via the admin API with the secret key (server-side only).

const env = {
  ASSETS: { fetch: async () => new Response('assets') },
  SUPABASE_URL: 'https://proj.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'pub-key',
  SUPABASE_SECRET_KEY: 'secret-key'
};

function req(token?: string) {
  return new Request('http://localhost/api/account', {
    method: 'DELETE',
    headers: token ? { authorization: `Bearer ${token}` } : {}
  });
}

afterEach(() => vi.unstubAllGlobals());

describe('DELETE /api/account', () => {
  it('503s when the secret key is not configured', async () => {
    const res = await worker.fetch(req('tok'), { ...env, SUPABASE_SECRET_KEY: undefined });
    expect(res.status).toBe(503);
  });

  it('401s without a bearer token', async () => {
    const res = await worker.fetch(req(), env);
    expect(res.status).toBe(401);
  });

  it('deletes the authenticated user via the admin API', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      calls.push({ url: String(url), init });
      if (String(url).endsWith('/auth/v1/user')) {
        return Response.json({ id: 'user-123', email: 'a@b.co' });
      }
      return new Response(null, { status: 204 });
    });
    const res = await worker.fetch(req('user-jwt'), env);
    expect(res.status).toBe(200);
    const del = calls.find((c) => String(c.url).includes('/auth/v1/admin/users/'));
    expect(del?.url).toBe('https://proj.supabase.co/auth/v1/admin/users/user-123');
    expect((del?.init?.headers as Record<string, string>).apikey).toBe('secret-key');
    // The caller's own token verified the identity first, with the publishable key.
    const who = calls.find((c) => String(c.url).endsWith('/auth/v1/user'));
    expect((who?.init?.headers as Record<string, string>).authorization).toBe('Bearer user-jwt');
    expect((who?.init?.headers as Record<string, string>).apikey).toBe('pub-key');
  });

  it('401s when supabase rejects the token', async () => {
    vi.stubGlobal('fetch', async () => new Response('nope', { status: 401 }));
    const res = await worker.fetch(req('bad'), env);
    expect(res.status).toBe(401);
  });
});
