/** DB catalog read (DR-29): exercise presentation (anim/variants/stages/
 * basis) comes from metadata.exercises via REST, cached in IndexedDB
 * (device-level 'catalogCache' store). The TS seed defs remain the
 * offline fallback — matched by name, DB rows override presentation
 * fields only. Personal media never arrives through here (public asset
 * refs only, metadata plane). */
import { db } from './db';
import { DAILY_108, type ExerciseDef, type StageDef } from './seed';
import { LIBRARY } from './library';
import { assetUrl } from './assets';
import { supabaseClient } from './supabase';
import type { SupabaseClient } from '@supabase/supabase-js';

export interface DbStage {
  name: string;
  sanskrit?: string;
  cue?: string;
  breath?: string;
  anim?: string;
  lead_leg?: boolean;
}

export interface DbExerciseRow {
  name: string;
  anim_url?: string | null;
  variants?: Array<{ name: string; difficulty_rank?: number }> | null;
  stages?: DbStage[] | null;
  default_sets?: number | null;
  default_reps?: number | null;
}

interface CatalogCacheRow {
  id: string;
  rows: DbExerciseRow[];
  fetchedAt: number;
}

function applyToDef(def: ExerciseDef, row: DbExerciseRow): void {
  if (row.anim_url) def.anim = row.anim_url;
  if (row.variants && row.variants.length) def.variants = row.variants.map((v) => v.name);
  if (row.stages && row.stages.length) {
    def.stages = row.stages.map((s): StageDef => ({
      name: s.name,
      ...(s.sanskrit ? { sanskrit: s.sanskrit } : {}),
      ...(s.cue ? { cue: s.cue } : {}),
      ...(s.breath ? { breath: s.breath } : {}),
      ...(s.anim ? { anim: s.anim } : {}),
      ...(s.lead_leg ? { leadLeg: true } : {})
    }));
  }
  if (row.default_sets != null) def.basisSets = row.default_sets;
  if (row.default_reps != null) def.basisReps = row.default_reps;
}

/** Override seed defs (Daily 108 + library entries) with DB rows matched
 * by name (case-insensitive). Returns how many defs were applied to.
 * Empty DB fields never clobber TS seed values. */
export function mergeDbExercises(rows: DbExerciseRow[]): number {
  if (!rows.length) return 0;
  const byName = new Map(rows.map((r) => [r.name.trim().toLowerCase(), r]));
  let applied = 0;
  for (const def of DAILY_108) {
    const row = byName.get(def.name.trim().toLowerCase());
    if (!row) continue;
    applyToDef(def, row);
    applied++;
  }
  for (const entry of LIBRARY) {
    const row = byName.get(entry.name.trim().toLowerCase());
    if (!row?.anim_url) continue;
    entry.anim = assetUrl(row.anim_url);
    applied++;
  }
  return applied;
}

async function cacheGet(): Promise<DbExerciseRow[]> {
  try {
    const hits = await db.getAll<CatalogCacheRow>('catalogCache');
    return hits.find((h) => h.id === 'meta')?.rows ?? [];
  } catch {
    return [];
  }
}

async function cachePut(rows: DbExerciseRow[]): Promise<void> {
  try {
    await db.put('catalogCache', { id: 'meta', rows, fetchedAt: Date.now() } satisfies CatalogCacheRow);
  } catch {
    // Cache is best-effort (tests run without IndexedDB).
  }
}

/** Fetch exercise presentation rows from metadata (anon public-read),
 * falling back to the IndexedDB cache when offline/unconfigured. */
export async function loadDbExercises(client: SupabaseClient | null = supabaseClient): Promise<DbExerciseRow[]> {
  if (client) {
    try {
      const { data, error } = await client
        .schema('metadata')
        .from('exercises')
        .select('name,anim_url,variants,stages,default_sets,default_reps')
        .eq('is_deleted', false)
        .abortSignal(AbortSignal.timeout(4000))
        .limit(500);
      if (!error && data) {
        const rows = data as unknown as DbExerciseRow[];
        await cachePut(rows);
        return rows;
      }
    } catch {
      // Fall through to cache.
    }
  }
  return cacheGet();
}
