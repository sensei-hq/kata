import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadDbExercises, mergeDbExercises, type DbExerciseRow } from './catalog';
import { DAILY_108 } from './seed';
import { LIBRARY } from './library';

const squats = () => DAILY_108.find((d) => d.id === 'squats')!;
const surya = () => DAILY_108.find((d) => d.id === 'surya-namaskar')!;
const saved: Array<{ def: (typeof DAILY_108)[number]; anim?: string; variants: string[]; stages?: unknown; basisSets: number; basisReps: number }> = [];

function snapshot(def: (typeof DAILY_108)[number]) {
  saved.push({ def, anim: def.anim, variants: [...def.variants], stages: def.stages, basisSets: def.basisSets, basisReps: def.basisReps });
}
afterEach(() => {
  for (const s of saved.splice(0)) {
    s.def.anim = s.anim;
    s.def.variants = s.variants;
    s.def.stages = s.stages as never;
    s.def.basisSets = s.basisSets;
    s.def.basisReps = s.basisReps;
  }
});

describe('mergeDbExercises (DR-29 DB catalog)', () => {
  it('overrides anim/variants/basis on the matching Daily 108 def by name', () => {
    const d = squats();
    snapshot(d);
    const n = mergeDbExercises([{
      name: 'Squats', anim_url: 'anim-squat-db.webp',
      variants: [{ name: 'Bodyweight', difficulty_rank: 1 }, { name: 'Pistol', difficulty_rank: 9 }],
      stages: [], default_sets: 4, default_reps: 25
    }]);
    expect(n).toBeGreaterThanOrEqual(1);
    expect(d.anim).toBe('anim-squat-db.webp');
    expect(d.variants).toEqual(['Bodyweight', 'Pistol']);
    expect(d.basisSets).toBe(4);
    expect(d.basisReps).toBe(25);
  });

  it('maps DB stages (snake lead_leg) onto the generic StageDef shape', () => {
    const d = surya();
    snapshot(d);
    mergeDbExercises([{
      name: 'surya namaskar', anim_url: null,
      variants: null,
      stages: [
        { name: 'Prayer pose', sanskrit: 'Pranamasana', cue: 'Settle.', breath: 'exhale', anim: 'anim-surya-1.webp' },
        { name: 'Lunge', anim: 'anim-surya-4.webp', lead_leg: true }
      ],
      default_sets: null, default_reps: null
    }]);
    expect(d.stages).toHaveLength(2);
    expect(d.stages![1]).toMatchObject({ name: 'Lunge', leadLeg: true, anim: 'anim-surya-4.webp' });
    expect(d.stages![0].sanskrit).toBe('Pranamasana');
  });

  it('ignores unknown exercise names and empty fields never clobber', () => {
    const d = squats();
    snapshot(d);
    const n = mergeDbExercises([
      { name: 'No Such Exercise', anim_url: 'x.webp', variants: null, stages: null, default_sets: null, default_reps: null },
      { name: 'Squats', anim_url: null, variants: [], stages: [], default_sets: null, default_reps: null }
    ]);
    expect(n).toBe(1); // Squats matched (unknown name ignored); no fields clobbered below
    expect(d.anim).toBe('anim-squat.webp');
    expect(d.variants.length).toBeGreaterThan(0);
  });

  it('also overrides library entry anims by name', () => {
    const entry = LIBRARY.find((e) => e.slug === 'push-standard')!;
    const before = entry.anim;
    try {
      mergeDbExercises([{ name: entry.name, anim_url: 'anim-lib-push-standard-db.webp', variants: null, stages: null, default_sets: null, default_reps: null }]);
      expect(entry.anim).toContain('anim-lib-push-standard-db.webp');
    } finally {
      entry.anim = before;
    }
  });
});

describe('loadDbExercises', () => {
  it('fetches metadata.exercises through the kavach /api transport', async () => {
    const rows: DbExerciseRow[] = [{ name: 'Squats', anim_url: 'a.webp', variants: [], stages: [], default_sets: 3, default_reps: 18 }];
    const fetchFn = vi.fn(async (url: unknown) => {
      expect(String(url)).toContain('/api/metadata/exercises?');
      expect(String(url)).toContain('is_deleted=eq.false');
      return new Response(JSON.stringify({ data: rows }), { status: 200, headers: { 'content-type': 'application/json' } });
    });
    const got = await loadDbExercises(fetchFn as never);
    expect(got).toEqual(rows);
  });

  it('returns [] when the transport fetch fails and no cache exists', async () => {
    const fetchFn = vi.fn(async () => { throw new Error('offline'); });
    expect(await loadDbExercises(fetchFn as never)).toEqual([]);
  });

  it('returns [] with no transport registered and no cache', async () => {
    expect(await loadDbExercises()).toEqual([]);
  });
});
