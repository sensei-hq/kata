/** Supabase seam (local-first step 1): when VITE_SUPABASE_URL +
 * VITE_SUPABASE_ANON_KEY are set (local stack: `supabase status`),
 * the sign-in gate can send magic links and a signed-in auth user
 * prefills onboarding. Unset → fully local mode, today's behavior.
 * Binding: the canonical local id stays the email hash
 * (userIdForEmail) on every device; the auth session only proves
 * identity. On profile save/login we sync display_name to
 * content.profiles (user_id = auth uuid) when a session exists,
 * and fetch it back on a fresh device to prefill setup.
 * Consent-gated fields (gender/height/weight per DDL) stay local. */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const supabaseClient: SupabaseClient | null = url && anonKey ? createClient(url, anonKey) : null;

/** False in fully-local mode (no Supabase env): no email service
 * exists, so first-run setup is the device-local form. */
export const supabaseEnabled = supabaseClient !== null;

/** Notify when an auth user signs in (e.g. the magic link opened
 * in this tab). No-op in local mode. Returns the unsubscribe. */
export function subscribeAuthUser(cb: (u: { id: string; email: string }) => void): () => void {
  if (!supabaseClient) return () => {};
  const { data } = supabaseClient.auth.onAuthStateChange((_event, session) => {
    const u = session?.user;
    if (u?.email) cb({ id: u.id, email: u.email });
  });
  return () => data.subscription.unsubscribe();
}

export async function requestMagicLink(email: string): Promise<boolean> {
  if (!supabaseClient) return false;
  const attempt = () =>
    supabaseClient.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: `${window.location.origin}/` }
    });
  let { error } = await attempt();
  // First-call-after-boot can lose an initialize race inside
  // supabase-js (observed fresh-context e2e: server never saw the
  // request, gate showed the failure text). One retry after a
  // beat lands it; a duplicate email is harmless (both links
  // work). A 429 never retries — the limiter window decides.
  if (error && (error as { status?: number }).status !== 429) {
    await new Promise((r) => setTimeout(r, 700));
    ({ error } = await attempt());
  }
  return !error;
}

/** End the Supabase session (logout): without this, a reload
 * resurrects the profile from the still-live auth session. */
export async function signOutAuth(): Promise<void> {
  if (!supabaseClient) return;
  await supabaseClient.auth.signOut().catch(() => {});
}

/** Erase the user's remote rows (delete account, step 1: while
 * the session JWT still authorizes owner deletes). Best-effort
 * across tables; returns false if any delete errored. */
export async function deleteRemoteUserData(authUserId: string): Promise<boolean> {
  if (!supabaseClient) return false;
  const targets: Array<[string, string]> = [
    ['content', 'user_sync_docs'],
    ['content', 'profiles'],
    ['tracking', 'workout_logs'],
    ['tracking', 'body_measurements'],
    ['tracking', 'meal_logs']
  ];
  const results = await Promise.all(
    targets.map(([schema, table]) =>
      supabaseClient.schema(schema).from(table).delete().eq('user_id', authUserId)
    )
  );
  return results.every((r) => !r.error);
}

/** Delete the auth user via the Worker's DELETE /api/account
 * (step 2: admin API with the server-side secret). False when
 * signed out, unconfigured, or unreachable (dev server). */
export async function deleteAuthUserViaWorker(): Promise<boolean> {
  if (!supabaseClient) return false;
  const { data } = await supabaseClient.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return false;
  const res = await fetch('/api/account', {
    method: 'DELETE',
    headers: { authorization: `Bearer ${token}` }
  }).catch(() => null);
  return !!res?.ok;
}

export async function fetchRemoteDisplayName(userId: string): Promise<string | null> {
  if (!supabaseClient) return null;
  const { data } = await supabaseClient.schema('content').from('profiles').select('display_name').eq('user_id', userId).maybeSingle();
  return (data?.display_name as string | null | undefined) ?? null;
}

export async function upsertRemoteDisplayName(userId: string, name: string): Promise<boolean> {
  if (!supabaseClient) return false;
  const { error } = await supabaseClient.schema('content').from('profiles').upsert({ user_id: userId, display_name: name }, { onConflict: 'user_id' });
  return !error;
}

/** Magic-link landings carry tokens in the URL hash, which the
 * client parses asynchronously at startup — a direct getUser()
 * can race ahead and miss the session. Wait for the first auth
 * state event (INITIAL_SESSION / SIGNED_IN) instead, with a
 * timeout fallback so signed-out device loads stay fast. */
export async function waitForAuthUser(
  timeoutMs = 2000,
  client: SupabaseClient | null = supabaseClient
): Promise<{ id: string; email: string } | null> {
  if (!client) return null;
  return new Promise((resolve) => {
    let settled = false;
    const finish = (u: { id: string; email: string } | null) => {
      if (settled) return;
      settled = true;
      sub.unsubscribe();
      resolve(u);
    };
    const { data: subHolder } = client.auth.onAuthStateChange((_event, session) => {
      const u = session?.user;
      finish(u?.email ? { id: u.id, email: u.email } : null);
    });
    const sub = subHolder.subscription;
    setTimeout(async () => {
      if (settled) return;
      finish(await currentAuthUserWith(client));
    }, timeoutMs);
  });
}

async function currentAuthUserWith(client: SupabaseClient): Promise<{ id: string; email: string } | null> {
  const { data } = await client.auth.getUser();
  const u = data.user;
  return u?.email ? { id: u.id, email: u.email } : null;
}

export interface RemoteProfileRow {
  display_name?: string | null;
  gender?: string | null;
  height_cm?: number | null;
  age_range?: string | null;
}

export async function fetchRemoteProfile(userId: string): Promise<RemoteProfileRow | null> {
  if (!supabaseClient) return null;
  const { data } = await supabaseClient.schema('content').from('profiles').select('display_name,gender,height_cm,age_range').eq('user_id', userId).maybeSingle();
  return (data as RemoteProfileRow | null) ?? null;
}

export async function upsertRemoteProfile(
  userId: string,
  row: { display_name: string; gender: string; height_cm: number; age_range: string; measurement_unit: string }
): Promise<boolean> {
  if (!supabaseClient) return false;
  const { error } = await supabaseClient.schema('content').from('profiles').upsert({ user_id: userId, ...row }, { onConflict: 'user_id' });
  return !error;
}

export async function currentAuthUser(): Promise<{ id: string; email: string } | null> {
  if (!supabaseClient) return null;
  const { data } = await supabaseClient.auth.getUser();
  const u = data.user;
  return u?.email ? { id: u.id, email: u.email } : null;
}
