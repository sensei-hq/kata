/** Kavach seam (DR-42 slice 1): identity and data transport run
 * through kavach (`@kavach/adapter-supabase`) instead of hand-rolled
 * Supabase REST. The root layout creates the kavach client and calls
 * registerKavach() (see src/routes/+layout.svelte); until then
 * (fully-local mode: no VITE_SUPABASE_* env) every function degrades
 * exactly as the old direct-client version did. Data calls go to the
 * kavach `/api` routes (routes.data in kavach.config.js) carrying the
 * session cookie — PostgREST still runs as `authenticated`, RLS is
 * unchanged. Binding unchanged: the canonical local id is the email
 * hash (userIdForEmail); the auth session only proves identity, and
 * the device profile copy stays a cache of the prod profile. */
export interface AuthSessionLike {
  user: { id: string; email: string };
  access_token?: string;
}

export interface AuthAdapterLike {
  onAuthChange(cb: (event: string, session: AuthSessionLike | null) => void): () => void;
}

export interface KavachClientLike {
  signIn(credentials: Record<string, unknown>): Promise<unknown>;
  signOut(): Promise<unknown>;
}

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** Remote identity configured (local stack or hosted). False in
 * fully-local mode (no Supabase env): no email service exists, so
 * first-run setup is the device-local form. */
export const supabaseEnabled = Boolean(url && anonKey);

let registeredClient: KavachClientLike | null = null;
let registeredAdapter: AuthAdapterLike | null = null;
let lastAccessToken: string | null = null;
let registrationWaiters: Array<() => void> = [];
const pendingSubscribers = new Set<{ cb: (u: { id: string; email: string }) => void; unsub: (() => void) | null; cancelled: boolean }>();

function whenRegistered(): Promise<void> {
  if (registeredAdapter) return Promise.resolve();
  return new Promise((resolve) => registrationWaiters.push(resolve));
}

async function awaitRegistration(timeoutMs: number): Promise<boolean> {
  if (registeredAdapter) return true;
  await Promise.race([whenRegistered(), new Promise((r) => setTimeout(r, timeoutMs))]);
  return registeredAdapter !== null;
}

/** Called once by the root layout after createKavach(). Also starts
 * a token tracker so deleteAuthUserViaWorker can present the current
 * access token without a second client. */
export function registerKavach(client: KavachClientLike, adapter: AuthAdapterLike): void {
  registeredClient = client;
  registeredAdapter = adapter;
  adapter.onAuthChange((_event, session) => {
    lastAccessToken = session?.access_token ?? null;
  });
  const waiters = registrationWaiters;
  registrationWaiters = [];
  for (const resolve of waiters) resolve();
  for (const entry of pendingSubscribers) {
    if (!entry.cancelled) entry.unsub = actuallySubscribe(entry.cb);
  }
  pendingSubscribers.clear();
}

function actuallySubscribe(cb: (u: { id: string; email: string }) => void): () => void {
  return registeredAdapter!.onAuthChange((_event, session) => {
    const u = session?.user;
    if (u?.email) cb({ id: u.id, email: u.email });
  });
}

function firstAuthUser(timeoutMs: number, source: AuthAdapterLike): Promise<{ id: string; email: string } | null> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (u: { id: string; email: string } | null) => {
      if (settled) return;
      settled = true;
      unsub();
      resolve(u);
    };
    const unsub = source.onAuthChange((_event, session) => {
      const u = session?.user;
      finish(u?.email ? { id: u.id, email: u.email } : null);
    });
    setTimeout(() => finish(null), timeoutMs);
  });
}

/** Notify when an auth user signs in (e.g. the magic link opened
 * in this tab). No-op until registered. Returns the unsubscribe. */
export function subscribeAuthUser(cb: (u: { id: string; email: string }) => void): () => void {
  if (registeredAdapter) return actuallySubscribe(cb);
  // Boot race: App subscribes before the layout registers the client
  // (child onMount runs first). Queue until registration lands.
  const entry = { cb, unsub: null as (() => void) | null, cancelled: false };
  pendingSubscribers.add(entry);
  return () => {
    entry.cancelled = true;
    entry.unsub?.();
    pendingSubscribers.delete(entry);
  };
}

/** Magic-link landings carry tokens in the URL hash, parsed async at
 * startup — wait for the first adapter auth event (INITIAL_SESSION)
 * instead of racing a direct read. Timeout → null (signed-out device
 * loads stay fast). */
export async function waitForAuthUser(
  timeoutMs = 2000,
  source?: AuthAdapterLike | null
): Promise<{ id: string; email: string } | null> {
  if (source) return firstAuthUser(timeoutMs, source);
  if (!(await awaitRegistration(timeoutMs))) return null;
  return firstAuthUser(timeoutMs, registeredAdapter!);
}

export async function currentAuthUser(): Promise<{ id: string; email: string } | null> {
  if (!(await awaitRegistration(1000))) return null;
  return firstAuthUser(1000, registeredAdapter!);
}

export interface MagicLinkOutcome {
  ok: boolean;
  rateLimited: boolean;
}

/** Map a kavach sign-in result to the gate's boolean contract.
 * Rate-limit detection preserves the old rule: a 429 (or rate-limit
 * message) never retries — the limiter window decides. */
export function magicLinkOutcome(result: unknown): MagicLinkOutcome {
  const r = (result ?? {}) as { type?: string; error?: { status?: number; message?: string } | null };
  const error = r.error ?? null;
  const rateLimited = error?.status === 429 || /rate/i.test(error?.message ?? '');
  return { ok: !error && r.type !== 'error', rateLimited };
}

export async function requestMagicLink(email: string): Promise<boolean> {
  if (!registeredClient && !(await awaitRegistration(3000))) return false;
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const attempt = async (): Promise<MagicLinkOutcome> => {
    try {
      return magicLinkOutcome(await registeredClient!.signIn({
        provider: 'magic', email, redirectTo: `${origin}/`
      }));
    } catch (e) {
      return magicLinkOutcome({ error: { message: e instanceof Error ? e.message : String(e) } });
    }
  };
  let outcome = await attempt();
  // First-call-after-boot can lose an initialize race (observed
  // fresh-context e2e: server never saw the request, gate showed the
  // failure text). One retry after a beat lands it; a duplicate email
  // is harmless (both links work). A 429 never retries.
  if (!outcome.ok && !outcome.rateLimited) {
    await new Promise((r) => setTimeout(r, 700));
    outcome = await attempt();
  }
  return outcome.ok;
}

/** End the session (logout): kavach signOut clears the server cookie
 * session too; the caller additionally wipes sb-* storage + reloads
 * (DR-40 hardening lives in App.svelte). */
export async function signOutAuth(): Promise<void> {
  lastAccessToken = null;
  if (!registeredClient) return;
  await registeredClient.signOut().catch(() => {});
}

// --- Kavach /api data transport (routes.data in kavach.config.js) ---

/** Unwrap a kavach data-route envelope: `{data}` → rows, `{error}` →
 * throw with the server message. Missing data → empty array. */
export function unwrapApiData(payload: unknown): unknown[] {
  const p = (payload ?? {}) as { data?: unknown; error?: { message?: string } | null };
  if (p.error) throw new Error(p.error.message ?? 'api error');
  return Array.isArray(p.data) ? p.data : [];
}

export interface ApiGetOptions {
  select?: string;
  limit?: number;
  signal?: AbortSignal;
  fetchFn?: typeof fetch;
}

/** Boot calls can race the layout's session-cookie sync (the cookie
 * lands a tick after the auth event the pull already consumed).
 * A 401 during that window is transient: retry with a short backoff
 * before surfacing failure. All three verbs are idempotent here
 * (GET, upsert-by-PK, delete-by-filter), so retrying is safe. */
async function retryOn401<T>(fn: () => Promise<T>): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i < 3; i++) {
    try {
      return await fn();
    } catch (e) {
      lastErr = e;
      if ((e as { status?: number })?.status !== 401 || i === 2) throw e;
      await new Promise((r) => setTimeout(r, 250 * (i + 1)));
    }
  }
  throw lastErr;
}

async function parseEnvelope(res: Response): Promise<unknown[]> {
  const payload = (await res.json().catch(() => null)) as unknown;
  try {
    const rows = unwrapApiData(payload);
    if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { status: res.status });
    return rows;
  } catch (e) {
    throw Object.assign(e as Error, { status: res.status });
  }
}

/** GET rows from a schema table through kavach /api:
 * `/api/<schema>/<table>?col=op.value&:select=...`. Throws on any
 * error envelope or non-2xx (callers decide their fallback). */
export async function apiGetRows(
  schema: string,
  table: string,
  filters: Record<string, string>,
  opts: ApiGetOptions = {}
): Promise<Record<string, unknown>[]> {
  const parts = Object.entries(filters).map(([k, v]) => `${k}=${encodeURIComponent(v)}`);
  if (opts.select) parts.push(`:select=${encodeURIComponent(opts.select)}`);
  if (opts.limit) parts.push(`:limit=${opts.limit}`);
  const fetchFn = opts.fetchFn ?? fetch;
  const rows = await retryOn401(async () => {
    const res = await fetchFn(`/api/${schema}/${table}?${parts.join('&')}`, {
      headers: { accept: 'application/json' },
      signal: opts.signal
    });
    return parseEnvelope(res);
  });
  return rows as Record<string, unknown>[];
}

/** POST rows to a schema table = upsert in kavach semantics (adapter
 * `post` action). Returns false on any failure; never throws. */
export async function apiUpsertRows(
  schema: string,
  table: string,
  rows: Record<string, unknown>[],
  fetchFn: typeof fetch = fetch
): Promise<boolean> {
  try {
    return await retryOn401(async () => {
      const res = await fetchFn(`/api/${schema}/${table}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify(rows)
      });
      await parseEnvelope(res);
      return res.ok;
    });
  } catch {
    return false;
  }
}

/** DELETE rows matching a kavach filter body (`{filter}` with
 * `col=op.value` entries). Returns false on any failure. */
export async function apiDeleteRows(
  schema: string,
  table: string,
  filter: Record<string, string>,
  fetchFn: typeof fetch = fetch
): Promise<boolean> {
  try {
    return await retryOn401(async () => {
      const res = await fetchFn(`/api/${schema}/${table}`, {
        method: 'DELETE',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ filter })
      });
      await parseEnvelope(res);
      return res.ok;
    });
  } catch {
    return false;
  }
}

/** Erase the user's remote rows (delete account, step 1: while the
 * session still authorizes owner deletes). Best-effort across
 * tables; returns false if any delete failed. */
export async function deleteRemoteUserData(authUserId: string): Promise<boolean> {
  if (!supabaseEnabled) return false;
  const targets: Array<[string, string]> = [
    ['content', 'user_sync_docs'],
    ['content', 'profiles'],
    ['tracking', 'workout_logs'],
    ['tracking', 'body_measurements'],
    ['tracking', 'meal_logs']
  ];
  const results = await Promise.all(
    targets.map(([schema, table]) => apiDeleteRows(schema, table, { user_id: `eq.${authUserId}` }))
  );
  return results.every(Boolean);
}

/** Delete the auth user via the Worker's DELETE /api/account
 * (step 2: admin API with the server-side secret). False when
 * signed out, unconfigured, or unreachable (dev server). Composing
 * this endpoint in front of kavach for SSR is plan slice 4. */
export async function deleteAuthUserViaWorker(): Promise<boolean> {
  if (!lastAccessToken) return false;
  const res = await fetch('/api/account', {
    method: 'DELETE',
    headers: { authorization: `Bearer ${lastAccessToken}` }
  }).catch(() => null);
  return !!res?.ok;
}

export async function fetchRemoteDisplayName(userId: string): Promise<string | null> {
  if (!supabaseEnabled) return null;
  try {
    const rows = await apiGetRows('content', 'profiles', { user_id: `eq.${userId}` }, { select: 'display_name' });
    return (rows[0]?.display_name as string | null | undefined) ?? null;
  } catch {
    return null;
  }
}

export async function upsertRemoteDisplayName(userId: string, name: string): Promise<boolean> {
  if (!supabaseEnabled) return false;
  return apiUpsertRows('content', 'profiles', [{ user_id: userId, display_name: name }]);
}

export interface RemoteProfileRow {
  display_name?: string | null;
  gender?: string | null;
  height_cm?: number | null;
  age_range?: string | null;
}

export async function fetchRemoteProfile(userId: string): Promise<RemoteProfileRow | null> {
  if (!supabaseEnabled) return null;
  try {
    const rows = await apiGetRows('content', 'profiles', { user_id: `eq.${userId}` }, { select: 'display_name,gender,height_cm,age_range' });
    return (rows[0] as RemoteProfileRow | undefined) ?? null;
  } catch {
    return null;
  }
}

export async function upsertRemoteProfile(
  userId: string,
  row: { display_name: string; gender: string; height_cm: number; age_range: string; measurement_unit: string }
): Promise<boolean> {
  if (!supabaseEnabled) return false;
  return apiUpsertRows('content', 'profiles', [{ user_id: userId, ...row }]);
}
