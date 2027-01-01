/** Supabase seam (local-first step 1): when VITE_SUPABASE_URL +
 * VITE_SUPABASE_ANON_KEY are set (local stack: `supabase status`),
 * the sign-in gate can send magic links and a signed-in auth user
 * prefills onboarding. Unset → fully local mode, today's behavior.
 * Binding: the canonical local id stays the email hash
 * (userIdForEmail) on every device; the auth session only proves
 * identity. On profile save/login we sync display_name to
 * user_data.user_profiles (id = auth uuid) when a session exists,
 * and fetch it back on a fresh device to prefill setup.
 * Consent-gated fields (gender/height/weight per DDL) stay local. */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const supabaseClient: SupabaseClient | null = url && anonKey ? createClient(url, anonKey) : null;

export async function requestMagicLink(email: string): Promise<boolean> {
  if (!supabaseClient) return false;
  const { error } = await supabaseClient.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: `${window.location.origin}/` }
  });
  return !error;
}

export async function fetchRemoteDisplayName(userId: string): Promise<string | null> {
  if (!supabaseClient) return null;
  const { data } = await supabaseClient.schema('user_data').from('user_profiles').select('display_name').eq('user_id', userId).maybeSingle();
  return (data?.display_name as string | null | undefined) ?? null;
}

export async function upsertRemoteDisplayName(userId: string, name: string): Promise<boolean> {
  if (!supabaseClient) return false;
  const { error } = await supabaseClient.schema('user_data').from('user_profiles').upsert({ user_id: userId, display_name: name }, { onConflict: 'user_id' });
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
  const { data } = await supabaseClient.schema('user_data').from('user_profiles').select('display_name,gender,height_cm,age_range').eq('user_id', userId).maybeSingle();
  return (data as RemoteProfileRow | null) ?? null;
}

export async function upsertRemoteProfile(
  userId: string,
  row: { display_name: string; gender: string; height_cm: number; age_range: string; measurement_unit: string }
): Promise<boolean> {
  if (!supabaseClient) return false;
  const { error } = await supabaseClient.schema('user_data').from('user_profiles').upsert({ user_id: userId, ...row }, { onConflict: 'user_id' });
  return !error;
}

export async function currentAuthUser(): Promise<{ id: string; email: string } | null> {
  if (!supabaseClient) return null;
  const { data } = await supabaseClient.auth.getUser();
  const u = data.user;
  return u?.email ? { id: u.id, email: u.email } : null;
}
