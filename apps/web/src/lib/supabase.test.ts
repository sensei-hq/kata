import { describe, expect, it, vi } from 'vitest';
import {
  apiDeleteRows, apiGetRows, apiUpsertRows, magicLinkOutcome, registerKavach, requestMagicLink,
  unwrapApiData, waitForAuthUser,
  type AuthAdapterLike, type AuthSessionLike, type KavachClientLike
} from './supabase';

type FakeUser = { id: string; email: string };

function fakeAdapter(session: AuthSessionLike, opts: { fire?: boolean } = {}): AuthAdapterLike {
  return {
    onAuthChange: (cb) => {
      if (opts.fire !== false) queueMicrotask(() => cb('INITIAL_SESSION', session));
      return () => {};
    }
  };
}

function fakeClient(over: Partial<KavachClientLike> = {}): KavachClientLike {
  return {
    signIn: vi.fn(async () => ({ type: 'success', data: {}, error: null })),
    signOut: vi.fn(async () => ({})),
    ...over
  };
}

describe('waitForAuthUser (kavach adapter source)', () => {
  it('resolves the user from the first auth event', async () => {
    const user: FakeUser = { id: 'uuid-1', email: 'jerry.thomas.in@icloud.com' };
    await expect(waitForAuthUser(200, fakeAdapter({ user }))).resolves.toEqual(user);
  });
  it('resolves null when the first event has no session', async () => {
    await expect(waitForAuthUser(200, fakeAdapter(null))).resolves.toBeNull();
  });
  it('times out to null when no auth event arrives', async () => {
    await expect(waitForAuthUser(20, fakeAdapter(null, { fire: false }))).resolves.toBeNull();
  });
});

describe('magicLinkOutcome', () => {
  it('success result is ok', () => {
    expect(magicLinkOutcome({ type: 'success', data: {}, error: null })).toEqual({ ok: true, rateLimited: false });
  });
  it('error result is not ok; status 429 counts as rate-limited', () => {
    expect(magicLinkOutcome({ type: 'error', error: { status: 429, message: 'rate limited' } })).toEqual({ ok: false, rateLimited: true });
    expect(magicLinkOutcome({ error: { status: 500, message: 'boom' } })).toEqual({ ok: false, rateLimited: false });
  });
  it('rate-limit message without a status still counts', () => {
    expect(magicLinkOutcome({ error: { message: 'Email rate limit exceeded' } }).rateLimited).toBe(true);
  });
});

describe('unwrapApiData (kavach /api envelope)', () => {
  it('returns the data array', () => {
    expect(unwrapApiData({ data: [{ a: 1 }] })).toEqual([{ a: 1 }]);
  });
  it('throws the server message on an error envelope', () => {
    expect(() => unwrapApiData({ error: { message: 'nope' } })).toThrow('nope');
  });
  it('missing data unwraps to an empty array', () => {
    expect(unwrapApiData({})).toEqual([]);
    expect(unwrapApiData(null)).toEqual([]);
  });
});

function stubFetchOk(payload: unknown) {
  return vi.fn(async () => new Response(JSON.stringify(payload), { status: 200, headers: { 'content-type': 'application/json' } }));
}

describe('kavach /api transport helpers', () => {
  it('apiGetRows builds schema-qualified path with eq filters and unwraps', async () => {
    const fetchFn = stubFetchOk({ data: [{ doc_key: 'sessions' }] });
    const rows = await apiGetRows('content', 'user_sync_docs', { user_id: 'eq.u-1' }, { select: 'doc_key,doc', fetchFn });
    expect(rows).toEqual([{ doc_key: 'sessions' }]);
    const url = String((fetchFn.mock.calls[0] as unknown[])[0]);
    expect(url).toContain('/api/content/user_sync_docs?');
    expect(url).toContain('user_id=eq.u-1');
    expect(url).toContain(':select=doc_key%2Cdoc');
  });
  it('apiGetRows throws on a 401 error envelope', async () => {
    const fetchFn = vi.fn(async () => new Response(JSON.stringify({ error: { message: 'Unauthorized' } }), { status: 401 }));
    await expect(apiGetRows('content', 'user_sync_docs', {}, { fetchFn })).rejects.toThrow('Unauthorized');
  });
  it('apiUpsertRows POSTs rows as JSON; envelope errors report false', async () => {
    const fetchFn = stubFetchOk({ data: [{ user_id: 'u' }] });
    await expect(apiUpsertRows('content', 'profiles', [{ user_id: 'u' }], fetchFn)).resolves.toBe(true);
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain('/api/content/profiles');
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual([{ user_id: 'u' }]);
    const bad = vi.fn(async () => new Response(JSON.stringify({ error: { message: 'rls' } }), { status: 403 }));
    await expect(apiUpsertRows('content', 'profiles', [{ user_id: 'u' }], bad)).resolves.toBe(false);
  });
  it('apiDeleteRows sends DELETE with a filter body', async () => {
    const fetchFn = stubFetchOk({ data: [] });
    await expect(apiDeleteRows('content', 'profiles', { user_id: 'eq.u-9' }, fetchFn)).resolves.toBe(true);
    const init = (fetchFn.mock.calls[0] as unknown[])[1] as RequestInit;
    expect(init.method).toBe('DELETE');
    expect(JSON.parse(String(init.body))).toEqual({ filter: { user_id: 'eq.u-9' } });
  });
});

describe('registered kavach client', () => {
  it('requestMagicLink signs in via the magic provider and maps success', async () => {
    const client = fakeClient();
    registerKavach(client, fakeAdapter(null));
    await expect(requestMagicLink('jerry.thomas.in@icloud.com')).resolves.toBe(true);
    expect(client.signIn).toHaveBeenCalledWith(expect.objectContaining({ provider: 'magic', email: 'jerry.thomas.in@icloud.com' }));
  });
  it('requestMagicLink returns false (no throw) when the client errors', async () => {
    const client = fakeClient({ signIn: vi.fn(async () => ({ type: 'error', error: { status: 500, message: 'boom' } })) });
    registerKavach(client, fakeAdapter(null));
    await expect(requestMagicLink('a@b.test')).resolves.toBe(false);
  });
});
