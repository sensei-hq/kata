/** IndexedDB storage adapter — hand-rolled, dependency-light.
 * Stores: sessions, exerciseState, weights, trackSettings,
 * avatarSettings, avatarSnapshots, programs, plans, fitCheckIns,
 * fitSettings, dietSettings, mealTemplates, dietLogs, profiles. Export/import is the future
 * katad/SQLite import format. A fileHandles store can be added here for
 * local-video playback (File System Access handles persist in IndexedDB)
 * without changing callers.
 */
import { DAILY_108 } from './seed';
import { DEFAULT_GAP_SEC } from './cadence';
import { LOCAL_USER_ID, activeUserId, type AvatarSettings, type AvatarSnapshot, type ExerciseState, type KataExport, type SessionRecord, type TrackSettings, type WeightRecord } from './types';
import { ACTIVE_PLAN_ID, defaultPlan, futurePrograms, normalizePlan, seedPrograms, type Plan, type Program } from './plan';
import { defaultFitSettings, type FitCheckIn, type FitSettings } from './fittest';
import { defaultDietSettings, seedMealTemplates, type DietLog, type DietSettings, type MealTemplate } from './diet';
import { buildUserIdMap, remapRecordUserIds, type UserProfile } from './profile';
import type { MediaLink } from './mediaScan';

const DB_NAME = 'kata';
const DB_VERSION = 10; // v10: catalogCache device-level DB-catalog cache (onupgradeneeded creates missing stores)
/** Data stores (exported/imported/reset). fileHandles (persisted File
 * System Access directory handles) and avatarPhoto (the user's selfie
 * reference blob) are device-local and NEVER exported or uploaded. */
export const STORES = ['sessions', 'exerciseState', 'weights', 'trackSettings', 'avatarSettings', 'avatarSnapshots', 'programs', 'plans', 'fitCheckIns', 'fitSettings', 'dietSettings', 'mealTemplates', 'dietLogs', 'profiles'] as const;
/** catalogCache: metadata.exercises presentation cache — device-level,
 * like the other *-local stores; never exported or uploaded. */
/** dietPhoto: meal photo blobs keyed by diet log id — device-local,
 * like avatarPhoto, and NEVER exported or uploaded. */
export type StoreName = (typeof STORES)[number] | 'fileHandles' | 'avatarPhoto' | 'dietPhoto' | 'profilePhotos' | 'mediaLinks' | 'catalogCache';
const ALL_STORES: StoreName[] = [...STORES, 'fileHandles', 'avatarPhoto', 'dietPhoto', 'profilePhotos', 'mediaLinks', 'catalogCache'];

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        for (const name of ALL_STORES) {
          if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        // Another tab bumping the version must not wedge migration.
        db.onversionchange = () => db.close();
        resolve(db);
      };
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

function tx<T>(store: StoreName, mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(store, mode);
        const req = run(t.objectStore(store));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      })
  );
}

export const db = {
  getAll<T>(store: StoreName): Promise<T[]> {
    return tx<T[]>(store, 'readonly', (s) => s.getAll() as IDBRequest<T[]>);
  },
  put<T>(store: StoreName, value: T): Promise<void> {
    return tx(store, 'readwrite', (s) => s.put(value)).then(() => undefined);
  },
  remove(store: StoreName, id: string): Promise<void> {
    return tx(store, 'readwrite', (s) => s.delete(id)).then(() => undefined);
  },
  clear(store: StoreName): Promise<void> {
    return tx(store, 'readwrite', (s) => s.clear()).then(() => undefined);
  }
};

export function defaultExerciseState(now = Date.now()): ExerciseState[] {
  return DAILY_108.map((e) => ({
    id: e.id,
    userId: activeUserId(),
    createdAt: now,
    updatedAt: now,
    variant: e.defaultVariant,
    mode: e.defaultMode,
    basisSets: e.basisSets,
    basisReps: e.basisReps,
    paceGapSec: DEFAULT_GAP_SEC
  }));
}

/** Load programs + the one active plan, seeding defaults when absent
 * (first run, or an older export imported without them). Stored program
 * metadata is refreshed from seed so copy/gradients stay current, while
 * the plan's name/order/inclusion are the user's and preserved. A plan
 * referencing unknown programs, or left empty, is repaired to defaults. */
export async function loadPlanState(): Promise<{ programs: Program[]; plan: Plan }> {
  const seeds = seedPrograms();
  const stored = await db.getAll<Program>('programs');
  const programs: Program[] = [];
  for (const seed of seeds) {
    const existing = stored.find((x) => x.id === seed.id);
    const merged = existing ? { ...seed, createdAt: existing.createdAt, updatedAt: existing.updatedAt } : seed;
    if (!existing) await db.put('programs', merged);
    programs.push(merged);
  }
  // User-created programs (custom workouts) persist in the same store.
  const seedIds = new Set(seeds.map((s) => s.id));
  for (const sp of stored) if (!seedIds.has(sp.id)) programs.push(sp);
  const plans = await db.getAll<Plan>('plans');
  const storedPlan = plans.find((x) => x.id === ACTIVE_PLAN_ID) ?? plans[0];
  // Queued placeholder blocks may reference coming-soon catalog programs.
  const known = new Set([...programs, ...futurePrograms()].map((x) => x.id));
  let plan: Plan;
  if (!storedPlan) {
    plan = defaultPlan();
    await db.put('plans', plan);
  } else {
    const entries = (storedPlan.entries ?? []).filter((e) => known.has(e.programId));
    const ids = (storedPlan.programIds ?? []).filter((id) => known.has(id));
    plan = normalizePlan({ ...storedPlan, entries, programIds: ids });
    if (JSON.stringify(plan) !== JSON.stringify(storedPlan)) await db.put('plans', plan);
  }
  return { programs, plan };
}

/** Load exercise state, seeding defaults for any exercise not yet stored. */
export async function loadExerciseState(): Promise<ExerciseState[]> {
  const stored = await db.getAll<ExerciseState>('exerciseState');
  const byId = new Map(stored.map((s) => [s.id, s]));
  const out: ExerciseState[] = [];
  for (const def of defaultExerciseState()) {
    const existing = byId.get(def.id);
    if (existing) out.push(existing);
    else {
      await db.put('exerciseState', def);
      out.push(def);
    }
  }
  return out;
}

/** Load Fit Test check-ins + settings, seeding the settings record. */
export async function loadFitState(): Promise<{ checkIns: FitCheckIn[]; settings: FitSettings }> {
  const checkIns = (await db.getAll<FitCheckIn>('fitCheckIns'))
    .sort((a, b) => a.day.localeCompare(b.day) || a.createdAt - b.createdAt);
  const rows = await db.getAll<FitSettings>('fitSettings');
  let settings = rows.find((x) => x.id === 'fit-test');
  if (!settings) {
    settings = defaultFitSettings(activeUserId());
    await db.put('fitSettings', settings);
  }
  return { checkIns, settings };
}

/** Load diet settings/templates/logs, seeding OMAD defaults (window,
 * A/B/C/D templates, weekly rotation) when absent — first run, reset,
 * or an older export imported without them. User edits are preserved. */
export async function loadDietState(): Promise<{
  settings: DietSettings; templates: MealTemplate[]; logs: DietLog[];
}> {
  let templates = (await db.getAll<MealTemplate>('mealTemplates'))
    .sort((a, b) => a.sortOrder - b.sortOrder);
  if (templates.length === 0) {
    templates = seedMealTemplates(activeUserId());
    for (const t of templates) await db.put('mealTemplates', t);
  }
  const rows = await db.getAll<DietSettings>('dietSettings');
  let settings = rows.find((x) => x.id === 'diet');
  if (!settings) {
    settings = defaultDietSettings(activeUserId());
    await db.put('dietSettings', settings);
  }
  const logs = (await db.getAll<DietLog>('dietLogs')).sort((a, b) => b.day.localeCompare(a.day));
  return { settings, templates, logs };
}

/** All local profiles (multi-profile devices: family/TV); the
 * active one is resolved from the cached session (profile.ts). */
export async function loadProfiles(): Promise<UserProfile[]> {
  return db.getAll<UserProfile>('profiles');
}
export async function saveUserProfile(p: UserProfile): Promise<void> {
  await db.put('profiles', p);
  // Legacy singleton records used id 'profile' — retire a duplicate
  // for the same user so loadProfiles never sees two heads.
  if (p.id !== 'profile') {
    const rows = await db.getAll<UserProfile>('profiles');
    for (const r of rows) {
      if (r.id === 'profile' && r.userId === p.userId) await db.remove('profiles', r.id);
    }
  }
}

/** Re-stamp every record from one user id to another (fresh-browser
 * onboarding: seeded defaults carry the legacy sentinel until the
 * email-derived identity exists). */
export async function reassignUserId(from: string, to: string): Promise<void> {
  for (const store of STORES) {
    const rows = await db.getAll<{ id: string; userId?: string }>(store);
    for (const r of rows) {
      if (r.userId === from) await db.put(store, { ...r, userId: to, updatedAt: Date.now() });
    }
  }
  const photo = await loadProfilePhoto(from);
  if (photo) {
    await saveProfilePhoto(to, photo);
    await deleteProfilePhoto(from);
  }
}

/** Erase every local record owned by a user (delete account).
 * Singleton setting rows without a userId (shared device prefs)
 * stay; everything stamped with the user id goes. */
export async function eraseUserData(userId: string): Promise<void> {
  for (const store of STORES) {
    const rows = await db.getAll<{ id: string; userId?: string }>(store);
    for (const r of rows) {
      if (r.userId === userId) await db.remove(store, r.id);
    }
  }
  await deleteProfilePhoto(userId);
}

/** Profile pictures chosen by upload: device-local blobs keyed by
 * user id (like avatarPhoto — never exported). */
export async function saveProfilePhoto(userId: string, blob: Blob): Promise<void> {
  await db.put('profilePhotos', { id: userId, blob, updatedAt: Date.now() });
}
export async function loadProfilePhoto(userId: string): Promise<Blob | null> {
  const rows = await db.getAll<{ id: string; blob: Blob }>('profilePhotos');
  return rows.find((r) => r.id === userId)?.blob ?? null;
}
export async function deleteProfilePhoto(userId: string): Promise<void> {
  await db.remove('profilePhotos', userId);
}

/** Meal photo: device-local blob keyed by diet log id. Never exported. */
export async function saveDietPhoto(logId: string, blob: Blob): Promise<void> {
  await db.put('dietPhoto', { id: logId, blob, updatedAt: Date.now() });
}
export async function loadDietPhoto(logId: string): Promise<Blob | null> {
  const rows = await db.getAll<{ id: string; blob: Blob }>('dietPhoto');
  return rows.find((r) => r.id === logId)?.blob ?? null;
}
export async function deleteDietPhoto(logId: string): Promise<void> {
  await db.remove('dietPhoto', logId);
}

export async function exportAll(): Promise<KataExport> {
  const [sessions, exerciseState, weights, trackSettings, avatarSettings, avatarSnapshots, programs, plans, fitCheckIns, fitSettings, dietSettings, mealTemplates, dietLogs, profiles] = await Promise.all([
    db.getAll<SessionRecord>('sessions'),
    db.getAll<ExerciseState>('exerciseState'),
    db.getAll<WeightRecord>('weights'),
    db.getAll<TrackSettings>('trackSettings'),
    db.getAll<AvatarSettings>('avatarSettings'),
    db.getAll<AvatarSnapshot>('avatarSnapshots'),
    db.getAll<Program>('programs'),
    db.getAll<Plan>('plans'),
    db.getAll<FitCheckIn>('fitCheckIns'),
    db.getAll<FitSettings>('fitSettings'),
    db.getAll<DietSettings>('dietSettings'),
    db.getAll<MealTemplate>('mealTemplates'),
    db.getAll<DietLog>('dietLogs'),
    db.getAll<UserProfile>('profiles')
  ]);
  return {
    app: 'kata',
    exportVersion: 1,
    exportedAt: new Date().toISOString(),
    userId: activeUserId(),
    sessions: sessions.sort((a, b) => a.startTs - b.startTs),
    exerciseState,
    weights: weights.sort((a, b) => a.day.localeCompare(b.day)),
    trackSettings,
    // Settings + snapshot metadata only — the selfie photo blob is
    // deliberately excluded; it never leaves this device.
    avatarSettings,
    avatarSnapshots: avatarSnapshots.sort((a, b) => a.day.localeCompare(b.day)),
    programs,
    plans,
    fitCheckIns: fitCheckIns.sort((a, b) => a.day.localeCompare(b.day)),
    fitSettings,
    dietSettings,
    mealTemplates,
    // Logs only — meal photo blobs stay on this device.
    dietLogs: dietLogs.sort((a, b) => a.day.localeCompare(b.day)),
    profiles
  };
}

/** Replace all local data with an export. Validates shape first. */
export async function importAll(data: unknown, targetUserId: string = activeUserId()): Promise<{ sessions: number; weights: number }> {
  const d = data as Partial<KataExport>;
  if (!d || d.app !== 'kata' || !Array.isArray(d.sessions) || !Array.isArray(d.exerciseState) || !Array.isArray(d.weights)) {
    throw new Error('Not a kata export file.');
  }
  for (const store of STORES) await db.clear(store);
  // Bridge local → deployed: canonicalize every userId (email
  // profiles → email-derived id; legacy profiles → target user).
  const map = buildUserIdMap(d.profiles ?? [], targetUserId);
  const putAll = async (store: StoreName, rows: Array<{ userId?: string }> | undefined) => {
    for (const r of remapRecordUserIds(rows ?? [], map)) await db.put(store, r);
  };
  await putAll('sessions', d.sessions);
  await putAll('exerciseState', d.exerciseState);
  await putAll('weights', d.weights);
  await putAll('trackSettings', d.trackSettings);
  await putAll('avatarSettings', d.avatarSettings);
  await putAll('avatarSnapshots', d.avatarSnapshots);
  // Older exports have no programs/plans — loadPlanState() seeds defaults.
  await putAll('programs', d.programs);
  await putAll('plans', d.plans);
  // Older exports have no fit/diet data — loadFitState/loadDietState seed.
  await putAll('fitCheckIns', d.fitCheckIns);
  await putAll('fitSettings', d.fitSettings);
  await putAll('dietSettings', d.dietSettings);
  await putAll('mealTemplates', d.mealTemplates);
  await putAll('dietLogs', d.dietLogs);
  const seen = new Set<string>();
  for (const p of d.profiles ?? []) {
    const userId = map.get(p.userId) ?? p.userId;
    if (seen.has(userId)) continue;
    seen.add(userId);
    await db.put('profiles', { ...p, id: userId, userId });
  }
  // Note: import never touches avatarPhoto/dietPhoto — exports carry no photos.
  return { sessions: d.sessions.length, weights: d.weights.length };
}

export async function saveDirHandle(id: string, handle: unknown): Promise<void> {
  await db.put('fileHandles', { id, handle });
}

export async function loadDirHandle<T>(id: string): Promise<T | null> {
  const rows = await db.getAll<{ id: string; handle: T }>('fileHandles');
  return rows.find((r) => r.id === id)?.handle ?? null;
}

/** Folder-scan links (catalog title -> actual filename): device-local
 * metadata only, never exported — like photos, they stay on this
 * device and import never touches them. */
export async function loadMediaLinks(): Promise<MediaLink[]> {
  return db.getAll<MediaLink>('mediaLinks');
}

export async function saveMediaLinks(links: MediaLink[]): Promise<void> {
  await db.clear('mediaLinks');
  // Spread to plain objects: callers pass $state-proxied values,
  // which IndexedDB structured clone rejects.
  for (const l of links) await db.put('mediaLinks', { ...l });
}

/** My Chibi selfie reference: stored ONLY in this device's IndexedDB.
 * Never exported, never uploaded, excluded from share cards. */
export async function saveAvatarPhoto(blob: Blob): Promise<void> {
  await db.put('avatarPhoto', { id: 'photo', blob, updatedAt: Date.now() });
}

export async function loadAvatarPhoto(): Promise<Blob | null> {
  const rows = await db.getAll<{ id: string; blob: Blob }>('avatarPhoto');
  return rows.find((r) => r.id === 'photo')?.blob ?? null;
}

export async function deleteAvatarPhoto(): Promise<void> {
  await db.remove('avatarPhoto', 'photo');
}

export async function resetAll(): Promise<void> {
  for (const store of STORES) await db.clear(store);
  await db.clear('avatarPhoto');
  await db.clear('dietPhoto');
  await db.clear('profilePhotos');
  for (const s of defaultExerciseState()) await db.put('exerciseState', s);
  await loadPlanState(); // reseed programs + default active plan
  await loadFitState();
  await loadDietState(); // reseed OMAD templates/rotation
}
