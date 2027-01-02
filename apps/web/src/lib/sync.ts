/** Cross-device sync (DR-23): profile + plan + tracking ride in
 * per-user JSON docs (`content.user_sync_docs`, keyed by auth
 * uuid) so what is tracked on desktop is available on phone.
 * Merge rules: sessions/weights/fit check-ins/exercise state union
 * by id (newer updatedAt wins per record); profile/plan are
 * last-writer-wins by document timestamp. Local records are
 * normalized to the canonical email-hash user id on push, and to
 * the device's target profile id on pull. Photos/file handles are
 * device-local and never synced (see db.ts). */
import { db, loadProfiles, saveUserProfile, type StoreName } from './db';
import { supabaseClient } from './supabase';
import { normalizeEmail, userIdForEmail, type UserProfile } from './profile';
import { ACTIVE_PLAN_ID, type Plan, type Program } from './plan';
import { activeUserId, type ExerciseState, type SessionRecord, type WeightRecord } from './types';
import type { FitCheckIn } from './fittest';

export type SyncDocKey = 'profile' | 'plan' | 'sessions' | 'weights' | 'fitCheckIns' | 'exerciseState';

export interface SyncDocPayload<T = unknown> {
  v: 1;
  updatedAt: number;
  data: T;
}

export interface SyncDocRow {
  doc_key: SyncDocKey;
  doc: SyncDocPayload;
  client_updated_at: string;
}

export function makeSyncDoc(key: SyncDocKey, data: unknown, now = Date.now()): SyncDocRow {
  return {
    doc_key: key,
    doc: { v: 1, updatedAt: now, data },
    client_updated_at: new Date(now).toISOString()
  };
}

/** Union by id; per-record newer updatedAt wins (missing = 0). */
export function mergeById<T extends { id: string; updatedAt?: number }>(local: T[], remote: T[]): T[] {
  const byId = new Map<string, T>();
  for (const r of local) byId.set(r.id, r);
  for (const r of remote) {
    const cur = byId.get(r.id);
    if (!cur || (r.updatedAt ?? 0) >= (cur.updatedAt ?? 0)) byId.set(r.id, r);
  }
  return [...byId.values()];
}

// --- Remote profile row mapping (content.profiles) ---

export function ageYearsToRange(age: number): string {
  if (!Number.isFinite(age) || age < 25) return '18-24';
  if (age <= 34) return '25-34';
  if (age <= 44) return '35-44';
  if (age <= 54) return '45-54';
  if (age <= 64) return '55-64';
  return '65+';
}

export function ageRangeToYears(range: string | null | undefined): number | undefined {
  switch (range) {
    case '18-24': return 21;
    case '25-34': return 30;
    case '35-44': return 40;
    case '45-54': return 50;
    case '55-64': return 60;
    case '65+': return 65;
    default: return undefined;
  }
}

export function profileToRemoteRow(p: UserProfile): {
  display_name: string;
  gender: string;
  height_cm: number;
  age_range: string;
  measurement_unit: string;
} {
  return {
    display_name: p.name,
    gender: p.gender,
    height_cm: p.heightCm,
    age_range: ageYearsToRange(p.ageYears),
    measurement_unit: 'cm'
  };
}

export function remoteRowToProfilePatch(
  row: { display_name?: string | null; gender?: string | null; height_cm?: number | null; age_range?: string | null } | null
): Partial<UserProfile> {
  if (!row) return {};
  const out: Partial<UserProfile> = {};
  if (row.display_name) out.name = row.display_name;
  if (row.gender === 'male' || row.gender === 'female') out.gender = row.gender;
  if (typeof row.height_cm === 'number') out.heightCm = Math.round(row.height_cm);
  const years = ageRangeToYears(row.age_range);
  if (years != null) out.ageYears = years;
  return out;
}

// --- Remote doc transport ---

export async function fetchSyncDocs(authUserId: string): Promise<SyncDocRow[]> {
  if (!supabaseClient) return [];
  const { data, error } = await supabaseClient
    .schema('content')
    .from('user_sync_docs')
    .select('doc_key,doc,client_updated_at')
    .eq('user_id', authUserId);
  if (error) throw new Error(error.message);
  return (data ?? []) as SyncDocRow[];
}

function ownRows<T extends { userId?: string }>(rows: T[], active: string, canonical: string): T[] {
  return rows.filter((r) => !r.userId || r.userId === active || r.userId === canonical);
}

function remap<T extends { userId?: string }>(rows: T[], canonical: string): T[] {
  return rows.map((r) => ({ ...r, userId: canonical }));
}

async function gatherDocs(active: string, canonical: string, now: number): Promise<SyncDocRow[]> {
  const rows: SyncDocRow[] = [];
  const profiles = await loadProfiles();
  const prof = profiles.find((p) => p.userId === active) ?? profiles.find((p) => p.userId === canonical);
  if (prof) rows.push(makeSyncDoc('profile', { ...prof, id: canonical, userId: canonical }, now));

  const plans = await db.getAll<Plan>('plans');
  const plan = plans.find((p) => p.id === ACTIVE_PLAN_ID) ?? plans[0];
  if (plan) {
    const programs = await db.getAll<Program>('programs');
    rows.push(makeSyncDoc('plan', { plan: { ...plan, userId: canonical }, programs: remap(programs, canonical) }, now));
  }

  const sessions = remap(ownRows(await db.getAll<SessionRecord>('sessions'), active, canonical), canonical);
  rows.push(makeSyncDoc('sessions', sessions, now));
  const weights = remap(ownRows(await db.getAll<WeightRecord>('weights'), active, canonical), canonical);
  rows.push(makeSyncDoc('weights', weights, now));
  const fitCheckIns = remap(ownRows(await db.getAll<FitCheckIn>('fitCheckIns'), active, canonical), canonical);
  rows.push(makeSyncDoc('fitCheckIns', fitCheckIns, now));
  const exerciseState = remap(ownRows(await db.getAll<ExerciseState>('exerciseState'), active, canonical), canonical);
  rows.push(makeSyncDoc('exerciseState', exerciseState, now));
  return rows;
}

/** Drop empty-array collection docs that could overwrite remote
 * records. `existing === null` means the remote fetch FAILED:
 * remote state is unknown, so every empty doc is unsafe — treating
 * failure as "remote empty" let a fresh client upsert [] over
 * stored fit check-ins/sessions (prod wipe, verified in e2e).
 * With a successful fetch, empties are dropped only where the
 * remote counterpart is non-empty. Non-empty docs always pass. */
export function filterUnsafeEmptyDocs(rows: SyncDocRow[], existing: SyncDocRow[] | null): SyncDocRow[] {
  const nonEmptyRemote = existing === null
    ? null
    : new Set(existing.filter((d) => Array.isArray(d.doc?.data) && (d.doc.data as unknown[]).length > 0).map((d) => d.doc_key));
  return rows.filter((r) => {
    if (!Array.isArray(r.doc.data) || (r.doc.data as unknown[]).length > 0) return true;
    return nonEmptyRemote !== null && !nonEmptyRemote.has(r.doc_key);
  });
}

/** Push local profile/plan/tracking to the signed-in user's sync
 * docs. Empty-array docs never overwrite a non-empty remote doc
 * (protects against a fresh device pushing before its pull). */
export async function pushSyncDocs(authUserId: string, authEmail: string): Promise<boolean> {
  if (!supabaseClient || !authEmail) return false;
  const canonical = userIdForEmail(authEmail);
  let rows = await gatherDocs(activeUserId(), canonical, Date.now());
  if (!rows.length) return false;
  try {
    const existing = await fetchSyncDocs(authUserId).catch(() => null);
    rows = filterUnsafeEmptyDocs(rows, existing);
    if (!rows.length) return false;
    const { error } = await supabaseClient.schema('content').from('user_sync_docs').upsert(
      rows.map((r) => ({
        user_id: authUserId,
        doc_key: r.doc_key,
        doc: r.doc,
        client_updated_at: r.client_updated_at,
        sync_version: Date.now()
      })),
      { onConflict: 'user_id,doc_key' }
    );
    return !error;
  } catch {
    return false;
  }
}

/** Retry a boolean attempt with exponential backoff; a thrown
 * attempt counts as failure. Defaults: 3 attempts (600ms, 1200ms). */
export async function pushWithRetry(
  fn: () => Promise<boolean>,
  attempts = 3,
  baseDelayMs = 600,
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms))
): Promise<boolean> {
  for (let i = 0; i < attempts; i++) {
    if (await fn().catch(() => false)) return true;
    if (i < attempts - 1) await sleep(baseDelayMs * 2 ** i);
  }
  return false;
}

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'failed';

export type SyncIndicatorKind = 'local-only' | 'syncing' | 'synced' | 'failed' | 'signed-in';
export interface SyncIndicator {
  kind: SyncIndicatorKind;
  label: string;
}

/** What the persistent nav pill says. Signed-out (cached profile,
    no live session) always wins: uploads are paused no matter what
    the last push status was — the state that silently stranded a
    Fit Test round locally on 2026-12-31. */
export function syncIndicator(input: { signedIn: boolean; status: SyncStatus; lastSyncedAt: number | null }): SyncIndicator {
  if (!input.signedIn) return { kind: 'local-only', label: 'Local only — not signed in' };
  if (input.status === 'syncing') return { kind: 'syncing', label: 'Syncing…' };
  if (input.status === 'failed') return { kind: 'failed', label: 'Sync failed' };
  if (input.status === 'synced') {
    const time = input.lastSyncedAt ? new Date(input.lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) : null;
    return { kind: 'synced', label: time ? `Synced ${time}` : 'Synced' };
  }
  return { kind: 'signed-in', label: 'Signed in' };
}

let syncStatus: SyncStatus = 'idle';
const syncListeners = new Set<(s: SyncStatus) => void>();
const syncWaiters: Array<{ resolve: (ok: boolean) => void; afterStart: number }> = [];
let cyclesStarted = 0;

function setSyncStatus(s: SyncStatus): void {
  syncStatus = s;
  for (const cb of syncListeners) cb(s);
}

export function subscribeSyncStatus(cb: (s: SyncStatus) => void): () => void {
  syncListeners.add(cb);
  cb(syncStatus);
  return () => { syncListeners.delete(cb); };
}

let pushTimer: ReturnType<typeof setTimeout> | null = null;
let pushInflight = false;
let pushQueued: { id: string; email: string } | null = null;

async function runQueuedPush(): Promise<void> {
  if (pushInflight || !pushQueued) return;
  pushInflight = true;
  const args = pushQueued;
  pushQueued = null;
  setSyncStatus('syncing');
  const myStart = ++cyclesStarted;
  const ok = await pushWithRetry(() => pushSyncDocs(args.id, args.email)).catch(() => false);
  setSyncStatus(ok ? 'synced' : 'failed');
  // Resolve only waiters enqueued before this cycle started.
  for (let i = syncWaiters.length - 1; i >= 0; i--) {
    if (syncWaiters[i].afterStart < myStart) {
      syncWaiters[i].resolve(ok);
      syncWaiters.splice(i, 1);
    }
  }
  pushInflight = false;
  if (pushQueued) void runQueuedPush();
}

/** Push now (no debounce) and resolve with the outcome — the
 * explicit Save-button path: attempt remote save, retry, report.
 * If the resolving cycle predated this Save (a boot/debounce push
 * already in flight), one fresh cycle carrying this payload runs
 * before failure is reported — Save must judge its own push. */
export async function syncNow(authUserId: string, authEmail: string): Promise<boolean> {
  if (!supabaseClient || !authEmail) return false;
  pushQueued = { id: authUserId, email: authEmail };
  if (pushTimer) clearTimeout(pushTimer);
  const done = new Promise<boolean>((resolve) => { syncWaiters.push({ resolve, afterStart: cyclesStarted }); });
  void runQueuedPush();
  if (await done) return true;
  pushQueued = { id: authUserId, email: authEmail };
  void runQueuedPush();
  return new Promise<boolean>((resolve) => { syncWaiters.push({ resolve, afterStart: cyclesStarted }); });
}

/** Debounced push for mutation call sites (session saved, plan
 * persisted, profile saved…): bursts collapse into one upload. */
export function queueSyncPush(authUserId: string, authEmail: string): void {
  pushQueued = { id: authUserId, email: authEmail };
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = setTimeout(() => void runQueuedPush(), 400);
}

/** Pull remote docs and merge into IndexedDB under targetUserId.
 * Returns the remotely-applied profile (newer than local), or null
 * when no remote profile was applied. */
export async function pullSyncDocs(
  authUserId: string,
  authEmail: string,
  targetUserId: string
): Promise<UserProfile | null> {
  const docs = await fetchSyncDocs(authUserId);
  if (!docs.length) return null;
  const byKey = new Map(docs.map((d) => [d.doc_key, d]));
  let appliedProfile: UserProfile | null = null;

  const localProfiles = await loadProfiles();
  const localProfile =
    localProfiles.find((p) => p.email && normalizeEmail(p.email) === normalizeEmail(authEmail)) ??
    localProfiles.find((p) => p.userId === targetUserId);

  const profDoc = byKey.get('profile');
  if (profDoc) {
    const remote = profDoc.doc?.data as UserProfile | undefined;
    if (remote && (!localProfile || profDoc.doc.updatedAt >= (localProfile.updatedAt ?? 0))) {
      appliedProfile = { ...remote, id: targetUserId, userId: targetUserId, email: remote.email || authEmail };
      await saveUserProfile(appliedProfile);
    }
  }

  const planDoc = byKey.get('plan');
  if (planDoc) {
    const data = planDoc.doc?.data as { plan?: Plan; programs?: Program[] } | undefined;
    const plans = await db.getAll<Plan>('plans');
    const localPlan = plans.find((p) => p.id === ACTIVE_PLAN_ID) ?? plans[0];
    if (data?.plan && (!localPlan || planDoc.doc.updatedAt >= (localPlan.updatedAt ?? 0))) {
      for (const pg of data.programs ?? []) await db.put('programs', { ...pg, userId: targetUserId });
      await db.put('plans', { ...data.plan, userId: targetUserId });
    }
  }

  const mergeStore = async <T extends { id: string; userId?: string; updatedAt?: number }>(
    key: SyncDocKey,
    store: StoreName
  ) => {
    const d = byKey.get(key);
    if (!d) return;
    const remoteRaw = (d.doc?.data as T[] | undefined) ?? [];
    const remote = remoteRaw.map((r) => ({ ...r, userId: targetUserId }));
    const localAll = await db.getAll<T>(store);
    const local = localAll.filter((r) => !r.userId || r.userId === targetUserId);
    const merged = mergeById(local, remote);
    for (const m of merged) await db.put(store, { ...m, userId: targetUserId });
  };
  await mergeStore('sessions', 'sessions');
  await mergeStore('weights', 'weights');
  await mergeStore('fitCheckIns', 'fitCheckIns');
  await mergeStore('exerciseState', 'exerciseState');

  return appliedProfile;
}
