import { describe, expect, it } from 'vitest';
import {
  ageRangeToYears, ageYearsToRange, filterUnsafeEmptyDocs, makeSyncDoc, mergeById, profileToRemoteRow, pushWithRetry, remoteRowToProfilePatch, syncIndicator,
  type SyncDocKey, type SyncDocRow
} from './sync';
import type { UserProfile } from './profile';

describe('mergeById (tracking union)', () => {
  const rec = (id: string, updatedAt: number, v = id) => ({ id, updatedAt, v });
  it('unions local-only and remote-only records', () => {
    const merged = mergeById([rec('a', 1)], [rec('b', 2)]);
    expect(merged.map((r) => r.id).sort()).toEqual(['a', 'b']);
  });
  it('newer updatedAt wins on conflict, either direction', () => {
    expect(mergeById([rec('a', 10, 'local')], [rec('a', 5, 'remote')])[0].v).toBe('local');
    expect(mergeById([rec('a', 5, 'local')], [rec('a', 10, 'remote')])[0].v).toBe('remote');
  });
  it('records without updatedAt compare as 0', () => {
    const merged = mergeById([{ id: 'a' } as { id: string; updatedAt?: number }], [{ id: 'a', updatedAt: 3 }]);
    expect(merged).toHaveLength(1);
    expect(merged[0].updatedAt).toBe(3);
  });
});

describe('sync doc envelope', () => {
  it('wraps payload with version + timestamp and ISO client time', () => {
    const row = makeSyncDoc('sessions' as SyncDocKey, [{ id: 's1' }], 1_700_000_000_000);
    expect(row.doc_key).toBe('sessions');
    expect(row.doc).toEqual({ v: 1, updatedAt: 1_700_000_000_000, data: [{ id: 's1' }] });
    expect(row.client_updated_at).toBe(new Date(1_700_000_000_000).toISOString());
  });
});

const profile: UserProfile = {
  id: 'u-a29401ff', userId: 'u-a29401ff', name: 'Jerry', email: 'jerry.thomas.in@icloud.com',
  gender: 'male', ageYears: 42, heightCm: 178, createdAt: 100, updatedAt: 200
};

describe('profile remote mapping', () => {
  it('maps full profile fields to the user_profiles row', () => {
    expect(profileToRemoteRow(profile)).toEqual({
      display_name: 'Jerry', gender: 'male', height_cm: 178, age_range: '35-44', measurement_unit: 'cm'
    });
  });
  it('age buckets round-trip to midpoint years', () => {
    expect(ageYearsToRange(30)).toBe('25-34');
    expect(ageYearsToRange(17)).toBe('18-24');
    expect(ageYearsToRange(70)).toBe('65+');
    expect(ageRangeToYears('25-34')).toBe(30);
    expect(ageRangeToYears('65+')).toBe(65);
    expect(ageRangeToYears(undefined)).toBeUndefined();
    expect(ageRangeToYears('junk')).toBeUndefined();
  });
  it('remote patch only includes present fields', () => {
    expect(remoteRowToProfilePatch({ display_name: 'Jerry' })).toEqual({ name: 'Jerry' });
    expect(remoteRowToProfilePatch({ display_name: 'Jerry', gender: 'male', height_cm: 178, age_range: '35-44' })).toEqual({
      name: 'Jerry', gender: 'male', heightCm: 178, ageYears: 40
    });
    expect(remoteRowToProfilePatch(null)).toEqual({});
  });
});

describe('filterUnsafeEmptyDocs (never overwrite remote records with [])', () => {
  const doc = (key: SyncDocKey, data: unknown): SyncDocRow => makeSyncDoc(key, data, 1000);
  const keys = (rows: SyncDocRow[]) => rows.map((r) => r.doc_key).sort();
  const profile = doc('profile', { name: 'Jerry' });
  const emptyFit = doc('fitCheckIns', []);
  const fitOne = doc('fitCheckIns', [{ id: 'f1' }]);

  it('remote fetch FAILED (null): every empty collection doc is dropped, data docs kept', () => {
    // The wiped-prod bug: fetch error was treated as "remote empty",
    // so a fresh client's [] docs upserted over stored records.
    expect(keys(filterUnsafeEmptyDocs([profile, emptyFit], null))).toEqual(['profile']);
    expect(keys(filterUnsafeEmptyDocs([profile, fitOne], null)).sort()).toEqual(['fitCheckIns', 'profile']);
  });
  it('remote non-empty + local empty: dropped (existing guard)', () => {
    expect(keys(filterUnsafeEmptyDocs([profile, emptyFit], [fitOne]))).toEqual(['profile']);
  });
  it('remote empty or absent + local empty: kept (harmless first push)', () => {
    expect(keys(filterUnsafeEmptyDocs([profile, emptyFit], []))).toEqual(['fitCheckIns', 'profile']);
    expect(keys(filterUnsafeEmptyDocs([profile, emptyFit], [doc('fitCheckIns', [])]))).toEqual(['fitCheckIns', 'profile']);
  });
  it('local non-empty always kept regardless of remote', () => {
    expect(keys(filterUnsafeEmptyDocs([fitOne], []))).toEqual(['fitCheckIns']);
    expect(keys(filterUnsafeEmptyDocs([fitOne], [fitOne]))).toEqual(['fitCheckIns']);
  });
});

describe('pushWithRetry', () => {
  const noSleep = async () => {};
  it('succeeds on first attempt without sleeping', async () => {
    let calls = 0;
    const sleeps: number[] = [];
    const ok = await pushWithRetry(async () => { calls++; return true; }, 3, 10, async (ms) => { sleeps.push(ms); });
    expect(ok).toBe(true);
    expect(calls).toBe(1);
    expect(sleeps).toEqual([]);
  });
  it('retries with exponential backoff until success', async () => {
    let calls = 0;
    const sleeps: number[] = [];
    const ok = await pushWithRetry(async () => { calls++; return calls >= 3; }, 3, 10, async (ms) => { sleeps.push(ms); });
    expect(ok).toBe(true);
    expect(calls).toBe(3);
    expect(sleeps).toEqual([10, 20]);
  });
  it('gives up after attempts and reports failure', async () => {
    let calls = 0;
    const ok = await pushWithRetry(async () => { calls++; return false; }, 3, 10, noSleep);
    expect(ok).toBe(false);
    expect(calls).toBe(3);
  });
  it('treats a thrown attempt as failure and keeps retrying', async () => {
    let calls = 0;
    const ok = await pushWithRetry(async () => { calls++; if (calls < 2) throw new Error('offline'); return true; }, 3, 10, noSleep);
    expect(ok).toBe(true);
    expect(calls).toBe(2);
  });
});

describe('syncIndicator (persistent nav pill)', () => {
  it('signed out with a cached profile: local-only, whatever the last status was', () => {
    // Jerry's 12-31 trap: profile on screen, uploads silently paused.
    expect(syncIndicator({ signedIn: false, status: 'idle', lastSyncedAt: null })).toEqual({ kind: 'local-only', label: 'Local only — not signed in' });
    expect(syncIndicator({ signedIn: false, status: 'synced', lastSyncedAt: 1700000000000 }).kind).toBe('local-only');
    expect(syncIndicator({ signedIn: false, status: 'failed', lastSyncedAt: null }).kind).toBe('local-only');
  });
  it('signed in + synced: shows the sync time', () => {
    const i = syncIndicator({ signedIn: true, status: 'synced', lastSyncedAt: 1700000000000 });
    expect(i.kind).toBe('synced');
    expect(i.label).toMatch(/^Synced \d{2}:\d{2}$/);
  });
  it('signed in + syncing/failed/idle map to their own kinds', () => {
    expect(syncIndicator({ signedIn: true, status: 'syncing', lastSyncedAt: null })).toEqual({ kind: 'syncing', label: 'Syncing…' });
    expect(syncIndicator({ signedIn: true, status: 'failed', lastSyncedAt: null })).toEqual({ kind: 'failed', label: 'Sync failed' });
    expect(syncIndicator({ signedIn: true, status: 'idle', lastSyncedAt: null })).toEqual({ kind: 'signed-in', label: 'Signed in' });
  });
});
