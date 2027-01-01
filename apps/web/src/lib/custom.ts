/** Build-your-own workout: pure logic for the builder (catalog
 * filtering by focus, sets/reps patterns, list ops, program creation).
 * Exercises are Daily-108-linked library entries (logged through the
 * exercise flow with their variant); patterns expand to per-set reps. */
import { LIBRARY, type LibCategory, type LibEntry } from './library';
import type { CustomExercise, Program } from './plan';
import { DAILY_108 } from './seed';
import { newId } from './types';

export type { CustomExercise, CustomWorkout } from './plan';

export type FocusFilter = 'all' | 'upper' | 'lower' | 'core' | 'calisthenics' | 'flexibility';

export const FOCUS_FILTERS: { id: FocusFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'upper', label: 'Upper body' },
  { id: 'lower', label: 'Lower body' },
  { id: 'core', label: 'Core' },
  { id: 'calisthenics', label: 'Calisthenics' },
  { id: 'flexibility', label: 'Flexibility' }
];

const UPPER_WORDS = ['chest', 'triceps', 'shoulder', 'back', 'biceps', 'forearm', 'lat'];
const LOWER_WORDS = ['glute', 'quad', 'hamstring', 'calf', 'calves', 'hip', 'leg', 'thigh'];
const CORE_WORDS = ['core', 'abs', 'oblique'];
const CALISTHENICS_IDS = new Set(['push-ups', 'pull-ups', 'squats', 'lunges']);

export function focusTagsFor(entry: LibEntry): string[] {
  const tags = new Set<string>();
  const muscles = entry.muscles.join(' ').toLowerCase();
  if (UPPER_WORDS.some((w) => muscles.includes(w))) tags.add('upper');
  if (LOWER_WORDS.some((w) => muscles.includes(w))) tags.add('lower');
  if (CORE_WORDS.some((w) => muscles.includes(w))) tags.add('core');
  if (entry.category === 'push' || entry.category === 'pull' || (entry.daily108 && CALISTHENICS_IDS.has(entry.daily108.exerciseId))) {
    tags.add('calisthenics');
  }
  if (entry.category === 'yoga' || entry.category === 'taichi') tags.add('flexibility');
  return [...tags];
}

/** Builder catalog: Daily-108-linked entries only (those are loggable),
 * filtered by focus tag and free-text name/slug search. */
export function filterLibrary(entries: LibEntry[], focus: FocusFilter, query: string): LibEntry[] {
  const q = query.trim().toLowerCase();
  return entries.filter((e) => {
    if (!e.daily108) return false;
    if (focus !== 'all' && !focusTagsFor(e).includes(focus)) return false;
    if (q && !`${e.name} ${e.slug} ${e.muscles.join(' ')}`.toLowerCase().includes(q)) return false;
    return true;
  });
}

const DEF_MUSCLES: Record<string, string[]> = {
  'push-ups': ['chest', 'triceps', 'core'],
  'pull-ups': ['back', 'biceps'],
  squats: ['glutes', 'quads'],
  lunges: ['glutes', 'quads'],
  abs: ['core'],
  'surya-namaskar': ['core', 'hips']
};
const DEF_CATEGORY: Record<string, LibCategory> = {
  'push-ups': 'push',
  'pull-ups': 'pull',
  squats: 'kickboxing',
  lunges: 'kickboxing',
  abs: 'kickboxing',
  'surya-namaskar': 'yoga'
};

/** Builder catalog: library entries plus a plain entry per Daily 108
 * exercise whose default variant has no library row (squats, lunges),
 * so every loggable exercise can be picked. */
export const BUILDER_CATALOG: LibEntry[] = (() => {
  const covered = new Set(
    LIBRARY.filter((e) => e.daily108).map((e) => `${e.daily108!.exerciseId}:${e.daily108!.variant}`)
  );
  const pseudo: LibEntry[] = DAILY_108.filter((def) => !covered.has(`${def.id}:${def.defaultVariant}`)).map((def) => ({
    slug: `daily-${def.id}`,
    name: def.name,
    category: DEF_CATEGORY[def.id] ?? 'kickboxing',
    difficulty: 'beginner',
    equipment: [],
    muscles: DEF_MUSCLES[def.id] ?? [],
    type: 'strength',
    anim: '',
    cues: [],
    mistakes: [],
    progression: '',
    regression: '',
    daily108: { exerciseId: def.id, variant: def.defaultVariant }
  }));
  return [...LIBRARY, ...pseudo];
})();

export function expandSets(ex: CustomExercise): number[] {
  const sets = Math.min(20, Math.max(1, Math.round(ex.sets) || 1));
  const reps = Math.min(200, Math.max(1, Math.round(ex.reps) || 1));
  return Array.from({ length: sets }, (_, i) => {
    if (ex.pattern === 'descending') return Math.max(1, reps - 2 * i);
    if (ex.pattern === 'ascending') return reps + 2 * i;
    return reps;
  });
}

export function plannedTotal(ex: CustomExercise): number {
  return expandSets(ex).reduce((a, b) => a + b, 0);
}

const keyOf = (ex: CustomExercise) => `${ex.exerciseId}:${ex.variant ?? ''}`;

export function addToWorkout(list: CustomExercise[], ex: CustomExercise): CustomExercise[] {
  if (list.some((x) => keyOf(x) === keyOf(ex))) return list;
  return [...list, ex];
}

export function removeFromWorkout(list: CustomExercise[], exerciseId: string, variant?: string): CustomExercise[] {
  return list.filter((x) => !(x.exerciseId === exerciseId && (variant === undefined || (x.variant ?? '') === variant)));
}

export function moveInWorkout(list: CustomExercise[], exerciseId: string, delta: -1 | 1, variant?: string): CustomExercise[] {
  const i = list.findIndex((x) => x.exerciseId === exerciseId && (variant === undefined || (x.variant ?? '') === variant));
  const j = i + delta;
  if (i < 0 || j < 0 || j >= list.length) return list;
  const next = [...list];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

export function updateExercise(list: CustomExercise[], exerciseId: string, patch: Partial<CustomExercise>, variant?: string): CustomExercise[] {
  return list.map((x) => (x.exerciseId === exerciseId && (variant === undefined || (x.variant ?? '') === variant) ? { ...x, ...patch } : x));
}

export function buildCustomProgram(name: string, exercises: CustomExercise[], userId: string, now = Date.now()): Program {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'workout';
  return {
    id: newId(),
    slug: `custom-${base}-${newId().slice(0, 6)}`,
    name: name.trim() || 'Custom workout',
    kind: 'custom',
    description: 'Your own workout — built from the exercise library.',
    coverEmoji: '🏋️',
    gradient: 'linear-gradient(150deg, rgb(var(--c-warm-2)), rgb(var(--c-calm)) 85%)',
    status: 'available',
    defaultDurationDays: 7,
    // Deep clone: builder $state proxies (incl nested interval) reject IDB clone.
    customWorkout: { exercises: exercises.map((e) => JSON.parse(JSON.stringify(e)) as CustomExercise) },
    userId,
    createdAt: now,
    updatedAt: now
  };
}
