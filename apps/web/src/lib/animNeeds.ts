/** Animation-needs derivation for the curated set: which loop files
 * don't exist yet, which Daily 108 variants have no mapping, and
 * which Les Mills inventory exercises still need a Daily mapping.
 * Used to generate docs/animation-needs.md for the animation batches. */
import { LIBRARY, LIB_VARIANT_ANIMS } from './library';
import { DAILY_108, LESMILLS_EXERCISES } from './seed';

export type AnimationNeedKind = 'library' | 'daily-variant' | 'inventory';

export interface AnimationNeed {
  key: string;
  kind: AnimationNeedKind;
  exercise: string;
  /** Loop filename expected once built (library needs only). */
  file?: string;
  exerciseId?: string;
  note: string;
}

const base = (p: string) => p.split('/').pop() ?? p;

export function animationNeeds(existingFiles: ReadonlySet<string>): AnimationNeed[] {
  const out: AnimationNeed[] = [];
  for (const e of LIBRARY) {
    const file = base(e.anim);
    if (!existingFiles.has(file)) {
      out.push({
        key: `lib:${e.slug}`,
        kind: 'library',
        exercise: e.name,
        file,
        exerciseId: e.daily108?.exerciseId,
        note: `${e.category} · ${e.difficulty} · ${e.muscles.join(', ')}`
      });
    }
  }
  for (const def of DAILY_108) {
    for (const variant of def.variants) {
      if (!LIB_VARIANT_ANIMS[`${def.id}:${variant}`]) {
        out.push({
          key: `variant:${def.id}:${variant}`,
          kind: 'daily-variant',
          exercise: `${def.name} — ${variant}`,
          exerciseId: def.id,
          note: 'No loop animation mapped for this variant yet'
        });
      }
    }
  }
  for (const inv of LESMILLS_EXERCISES) {
    if (!inv.exerciseId) {
      out.push({
        key: `inventory:${inv.name}`,
        kind: 'inventory',
        exercise: inv.name,
        note: `Les Mills inventory (${inv.focus.join(', ')}) — no Daily 108 mapping yet`
      });
    }
  }
  const kindRank: Record<AnimationNeedKind, number> = { library: 0, 'daily-variant': 1, inventory: 2 };
  out.sort((a, b) => kindRank[a.kind] - kindRank[b.kind] || a.exercise.localeCompare(b.exercise));
  return out;
}
