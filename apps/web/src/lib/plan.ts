/** Plan model — one active plan, composed of programs.
 *
 * A Program is a calendar (dated schedule, e.g. Les Mills Combat Hybrid)
 * or a daily-target routine (e.g. Daily 108). A Plan is the user's one
 * active combination: an ordered list of program ids. The Programs screen
 * is the mix-and-match builder over the catalog; Today and /active only
 * ever show programs included in the active plan (excluding a program
 * hides it — its logged data is preserved).
 *
 * Program ids are deterministic UUIDs (stable across devices/exports so
 * katad/SQLite can join on them later); slugs are the human route form.
 * Both resolve: /active/daily-108 and /active/<uuid> are the same page.
 */
import { activeUserId } from './types';

export type ProgramKind = 'calendar' | 'daily-target' | 'custom';

/** content.programs.difficulty — capability tier for fit-test matching. */
export type Difficulty = 'beginner' | 'intermediate' | 'advanced' | 'expert';

/** User-added YouTube playlist metadata (mirrors content.media_references
 * streaming_url + programs.origin provenance at sync time). */
export interface YoutubePlaylistMeta {
  playlistId: string;
  url: string;
  visibility: 'private' | 'public-catalog';
  ownership: 'mine' | 'theirs';
  sessionMinutes: number;
  creator?: string;
  /** Enriched calendar: one entry per playlist video, in order. */
  items?: { videoId: string; title: string; durationSec?: number }[];
}

export interface Program {
  /** Deterministic UUID — stable identity for storage/sync. */
  id: string;
  /** Human route slug, e.g. 'daily-108'. */
  slug: string;
  name: string;
  kind: ProgramKind;
  description: string;
  coverEmoji: string;
  /** CSS gradient for the cover tile. */
  gradient: string;
  /** 'coming-soon' catalog placeholders are preview-only, not includable. */
  status: 'available' | 'coming-soon';
  /** Suggested block length when queued (e.g. 21, 90). */
  defaultDurationDays?: number;
  difficulty?: Difficulty;
  customWorkout?: CustomWorkout;
  youtube?: YoutubePlaylistMeta;
  userId: string;
  createdAt: number;
  updatedAt: number;
}

export type RepPattern = 'flat' | 'descending' | 'ascending';

export interface CustomExercise {
  /** Daily 108 exercise id (e.g. 'push-ups') — logged through the
exercise flow. */
  exerciseId: string;
  variant?: string;
  sets: number;
  reps: number;
  pattern: RepPattern;
  /** Free-text resistance (e.g. '20 kg', 'band') shown in the plan. */
  weight?: string;
  /** Work/rest interval format — tracked with the interval timer
   * instead of reps when set. */
  interval?: { workSec: number; restSec: number; rounds: number };
}

export interface CustomWorkout {
  exercises: CustomExercise[];
}

export type PlanRole = 'foundation' | 'block';
export type BlockStatus = 'active' | 'queued' | 'completed';

/** One program's place in the plan. Foundation = always-on base with no
 * end date (Daily 108). Block = a dated rotation on top (Les Mills 60d,
 * then 21 Day Fix 21d, then P90X3 90d…): one block is active, the rest
 * queue behind it with projected dates chained from its end. */
export interface PlanEntry {
  programId: string;
  role: PlanRole;
  /** Blocks only. */
  durationDays?: number;
  /** Blocks only, YYYY-MM-DD. Queued blocks may omit it — projected. */
  startDate?: string;
  /** Blocks only. */
  status?: BlockStatus;
}

export interface Plan {
  id: string;
  name: string;
  /** Ordered program ids in the plan (kept in sync with entries). */
  programIds: string[];
  entries: PlanEntry[];
  userId: string;
  createdAt: number;
  updatedAt: number;
}

export const LES_MILLS_PROGRAM_ID = '6f3a9c2e-1b4d-4e8a-9c01-2d5f7a8b3e10';
export const DAILY_108_PROGRAM_ID = 'a17d4e90-5c62-4b3f-8d44-91e0c6f2b7a5';
export const ACTIVE_PLAN_ID = 'c84b1f27-93a0-4d6e-b512-7e9a03d48c61';

function program(
  id: string,
  slug: string,
  name: string,
  kind: ProgramKind,
  description: string,
  coverEmoji: string,
  gradient: string,
  status: Program['status'],
  now: number,
  defaultDurationDays?: number,
  difficulty?: Difficulty
): Program {
  return { id, slug, name, kind, description, coverEmoji, gradient, status, defaultDurationDays, difficulty, userId: activeUserId(), createdAt: now, updatedAt: now };
}

/** Programs that exist today — seeded into IndexedDB, includable. */
export function seedPrograms(now = Date.now()): Program[] {
  return [
    program(
      LES_MILLS_PROGRAM_ID,
      'les-mills-combat-hybrid',
      'Les Mills Combat Hybrid',
      'calendar',
      'Ultimate Warrior Hybrid — 60-day martial-arts cardio calendar, rest every Sunday. Videos play from your local folder.',
      '🥋',
      'linear-gradient(150deg, rgb(var(--c-calm-2)), rgb(var(--c-warm)) 78%)',
      'available',
      now,
      60,
      'advanced'
    ),
    program(
      DAILY_108_PROGRAM_ID,
      'daily-108',
      'Daily 108',
      'daily-target',
      'Six exercises × 108 reps a day (648 total): Surya Namaskar, push-ups, squats, lunges, pull-ups and martial-arts abs.',
      '🔥',
      'linear-gradient(150deg, rgb(var(--c-warm)), rgb(var(--c-gold-2)) 85%)',
      'available',
      now
    )
  ];
}

/** Catalog placeholders — preview only until their calendars are imported.
 * Not persisted, not includable; clearly labelled "coming soon". */
export function futurePrograms(now = 0): Program[] {
  return [
    program('d2e51a84-7f09-4c3b-a6d8-3b90e5f14c72', '21-day-fix-extreme', '21 Day Fix Extreme', 'calendar', '21-day structured calendar from your Fitness library — import coming soon.', '📅', 'linear-gradient(150deg, rgb(var(--c-sky-hue)), rgb(var(--c-calm)) 85%)', 'coming-soon', now, 21, 'intermediate'),
    program('8b04c6d1-2a97-45e5-9f30-6c1d8a52e493', 'p90x3-deluxe', 'P90X3 Deluxe', 'calendar', '30-minute extreme workouts calendar from your Fitness library — import coming soon.', '💥', 'linear-gradient(150deg, rgb(var(--c-warm-2)), rgb(var(--c-warm)) 85%)', 'coming-soon', now, 90, 'advanced'),
    program('f59a03be-61d4-4e27-b8c9-05a7d3e96f18', 'darebee', 'Darebee', 'daily-target', 'Pick-a-workout daily challenges — coming soon.', '🎯', 'linear-gradient(150deg, rgb(var(--c-gold-2)), rgb(var(--c-warm)) 85%)', 'coming-soon', now, 30, 'beginner'),
    program('3c7e98a5-0d42-4b61-9a25-8f4b6d01c3e7', 'yoga-flow', 'Yoga Flow', 'daily-target', 'Daily yoga practice built from the Library yoga moves — coming soon.', '🧘', 'linear-gradient(150deg, rgb(var(--c-calm)), rgb(var(--c-mist-hue)) 85%)', 'coming-soon', now, 30, 'beginner'),
    program('9a2d47f0-5e83-41c6-b904-2d7f1a68c5b9', 'tai-chi-qigong', 'Tai Chi & Qigong', 'daily-target', 'Slow daily form practice from the Library tai chi set — coming soon.', '☯️', 'linear-gradient(150deg, rgb(var(--c-mist-hue)), rgb(var(--c-calm-2)) 85%)', 'coming-soon', now, 30, 'beginner'),
    program('b3f17c2a-8d4e-4f6a-9c21-5e7a0d3b8f42', 'befit-30-day-six-pack-abs', 'BeFit: 30-Day Six Pack Abs', 'calendar', 'YouTube program — plays on YouTube (external, no download or cache); calendar import coming soon.', '💪', 'linear-gradient(150deg, rgb(var(--c-warm-2)), rgb(var(--c-gold-2)) 85%)', 'coming-soon', now, 30, 'intermediate'),
    program('a91d5e77-3c2b-4e8f-b650-72d94c1e5a09', 'yoga-with-adriene-30-days', 'Yoga With Adriene: 30 Days of Yoga', 'calendar', 'YouTube program — plays on YouTube (external, no download or cache); calendar import coming soon.', '🧘', 'linear-gradient(150deg, rgb(var(--c-calm)), rgb(var(--c-mist-hue)) 85%)', 'coming-soon', now, 30, 'beginner'),
    program('c47b92d6-5f1a-4d3e-8a76-1b9e04f5c238', '30-day-calisthenics', '30-Day Calisthenics Challenge', 'calendar', 'YouTube beginner calisthenics challenge — plays on YouTube (external, no download or cache); calendar import coming soon.', '🤸', 'linear-gradient(150deg, rgb(var(--c-sky-hue)), rgb(var(--c-calm)) 85%)', 'coming-soon', now, 30, 'beginner'),
    program('d59e04f7-6a2b-4c5e-9f83-2c8a16d9e405', 'tabata-challenges', 'Tabata Challenges', 'calendar', 'YouTube HIIT collection — plays on YouTube (external, no download or cache); calendar import coming soon.', '⏱️', 'linear-gradient(150deg, rgb(var(--c-warm-2)), rgb(var(--c-warm)) 85%)', 'coming-soon', now, 30, 'intermediate'),
    program('e71a93b8-1d5f-4e72-a6c9-48f03b7d6210', 'fitness-blender-workouts', 'Fitness Blender Workouts', 'calendar', 'YouTube workouts for every level — plays on YouTube (external, no download or cache); calendar import coming soon.', '🎬', 'linear-gradient(150deg, rgb(var(--c-sky-hue)), rgb(var(--c-calm-2)) 85%)', 'coming-soon', now, 30, 'intermediate'),
    program('f83b60c9-2e6a-4f81-b7d5-59a14c8e7321', 'jordan-yeoh-workouts', 'Jordan Yeoh Workouts', 'calendar', 'YouTube bodyweight + weights workouts — plays on YouTube (external, no download or cache); calendar import coming soon.', '🏋️', 'linear-gradient(150deg, rgb(var(--c-gold-2)), rgb(var(--c-warm)) 85%)', 'coming-soon', now, 30, 'advanced'),
    program('a95c17d2-4b8e-4a90-c3f2-61b25d9f8432', 'zuzka-light-workouts', 'Zuzka Light Workouts', 'calendar', 'YouTube home workouts — plays on YouTube (external, no download or cache); calendar import coming soon.', '✨', 'linear-gradient(150deg, rgb(var(--c-calm-2)), rgb(var(--c-gold)) 85%)', 'coming-soon', now, 30, 'intermediate'),
    program('b06d28e3-5c9f-4b01-d4e3-72c36e0a9543', 'delauer-30-minute-workouts', 'Thomas DeLauer: 30-Minute Workouts', 'calendar', 'YouTube 30-minute metabolic workouts — plays on YouTube (external, no download or cache); calendar import coming soon.', '🔥', 'linear-gradient(150deg, rgb(var(--c-warm)), rgb(var(--c-calm-2)) 85%)', 'coming-soon', now, 30, 'intermediate'),
    program('c18e39f4-6d0a-4c12-e5f4-83d47f1b0654', 'leo-moves-30-minute', 'Leo Moves: 30-Minute Sessions', 'calendar', 'YouTube mobility + 30-minute sessions — plays on YouTube (external, no download or cache); calendar import coming soon.', '🌿', 'linear-gradient(150deg, rgb(var(--c-mist-hue)), rgb(var(--c-sky-hue)) 85%)', 'coming-soon', now, 30, 'beginner'),
    program('d29f40a5-7e1b-4d23-f6a5-94e58f2c0765', 'military-workouts', 'Military Workouts', 'calendar', 'YouTube collection of military-style workouts — plays on YouTube (external, no download or cache); calendar import coming soon.', '🎖️', 'linear-gradient(150deg, rgb(var(--c-warm)), rgb(var(--c-gold-2)) 85%)', 'coming-soon', now, 30, 'intermediate'),
    program('e30a51b6-8f2c-4e34-a7b6-a5f69a3d1876', 'full-body-workouts', 'Full Body Workouts', 'calendar', 'YouTube full-body workout collection — plays on YouTube (external, no download or cache); calendar import coming soon.', '🏃', 'linear-gradient(150deg, rgb(var(--c-sky-hue)), rgb(var(--c-warm)) 85%)', 'coming-soon', now, 30, 'intermediate'),
    program('f41b62c7-9a3d-4f45-b8c7-b6a7ab4e2987', 'chair-seated-workouts', 'Chair & Seated Workouts', 'calendar', 'Seated/chair-friendly YouTube workouts for getting moving gently — plays on YouTube (external, no download or cache); calendar import coming soon.', '🪑', 'linear-gradient(150deg, rgb(var(--c-calm)), rgb(var(--c-mist-hue)) 85%)', 'coming-soon', now, 30, 'beginner'),
    program('a52c73d8-0b4e-4a56-c9d8-c7b8bc5f3a98', 'beachbody-programs', 'Beachbody Programs', 'calendar', 'Beachbody calendars for owned DVDs (P90X3, 21 Day Fix in Programs) plus public previews on YouTube — linked local copies play here; we host no videos.', '🏖️', 'linear-gradient(150deg, rgb(var(--c-gold)), rgb(var(--c-warm-2)) 85%)', 'coming-soon', now, 30, 'intermediate'),
    program('b63d84e9-1c5f-4b67-da9e-d8c9cd6a4b09', 'hasfit-workouts', 'HASfit Workouts', 'calendar', 'YouTube low-impact + chair/seated workouts — plays on YouTube (external, no download or cache); calendar import coming soon.', '💪', 'linear-gradient(150deg, rgb(var(--c-calm)), rgb(var(--c-sky-hue)) 85%)', 'coming-soon', now, 30, 'beginner'),
    program('c74e95fa-2d6a-4c78-ebaf-e9da7e7b5c1a', 'caroline-girvan-workouts', 'Caroline Girvan Workouts', 'calendar', 'YouTube strength + full-body workouts — plays on YouTube (external, no download or cache); calendar import coming soon.', '🔥', 'linear-gradient(150deg, rgb(var(--c-warm-2)), rgb(var(--c-gold)) 85%)', 'coming-soon', now, 30, 'advanced')
  ];
}

/** External YouTube entry points by program slug (search URLs — no
 * pinned video IDs, no embedding/download/cache: playback happens
 * on YouTube). Mirrors content.media_references (streaming_url,
 * platform=youtube); the P1 catalog import pins canonical watch
 * URLs/tracks per program. */
export const YOUTUBE_PROGRAM_LINKS: Record<string, string> = {
  'befit-30-day-six-pack-abs': 'https://www.youtube.com/results?search_query=BeFit+30+Day+Six+Pack+Abs',
  'yoga-with-adriene-30-days': 'https://www.youtube.com/results?search_query=Yoga+With+Adriene+30+Days+of+Yoga',
  '30-day-calisthenics': 'https://www.youtube.com/results?search_query=30+day+beginner+calisthenics+challenge',
  'tabata-challenges': 'https://www.youtube.com/results?search_query=tabata+workout+challenge',
  'fitness-blender-workouts': 'https://www.youtube.com/results?search_query=Fitness+Blender+workouts',
  'jordan-yeoh-workouts': 'https://www.youtube.com/results?search_query=Jordan+Yeoh+workout',
  'zuzka-light-workouts': 'https://www.youtube.com/results?search_query=Zuzka+Light+workout',
  'delauer-30-minute-workouts': 'https://www.youtube.com/results?search_query=Thomas+DeLauer+30+minute+workout',
  'leo-moves-30-minute': 'https://www.youtube.com/results?search_query=Leo+Moves+30+minute+workout',
  'military-workouts': 'https://www.youtube.com/results?search_query=military+style+workout',
  'full-body-workouts': 'https://www.youtube.com/results?search_query=full+body+workout',
  'chair-seated-workouts': 'https://www.youtube.com/results?search_query=chair+workout+for+seniors+seated+exercise',
  'beachbody-programs': 'https://www.youtube.com/results?search_query=Beachbody+workouts',
  'hasfit-workouts': 'https://www.youtube.com/results?search_query=HASfit+workouts',
  'caroline-girvan-workouts': 'https://www.youtube.com/results?search_query=Caroline+Girvan+workout'
};

/** Typical session length (minutes) per YouTube program — the external
 * timer auto-completes the workout at this length when no local file
 * is linked. Estimates; stop anytime to log a partial instead. */
export const YOUTUBE_SESSION_MINUTES: Record<string, number> = {
  'befit-30-day-six-pack-abs': 30,
  'yoga-with-adriene-30-days': 25,
  '30-day-calisthenics': 20,
  'tabata-challenges': 15,
  'fitness-blender-workouts': 20,
  'jordan-yeoh-workouts': 20,
  'zuzka-light-workouts': 15,
  'delauer-30-minute-workouts': 30,
  'leo-moves-30-minute': 30,
  'military-workouts': 30,
  'full-body-workouts': 30,
  'chair-seated-workouts': 15,
  'beachbody-programs': 30,
  'hasfit-workouts': 20,
  'caroline-girvan-workouts': 30
};

/** Canonical/external URL for a program: user playlist metadata wins,
 * then the seeded catalog map. */
export function youtubeUrlFor(p: Program): string | undefined {
  return p.youtube?.url ?? YOUTUBE_PROGRAM_LINKS[p.slug];
}

export function youtubeMinutesFor(p: Program): number {
  return p.youtube?.sessionMinutes ?? YOUTUBE_SESSION_MINUTES[p.slug] ?? 20;
}

/** Default active plan: Les Mills Combat Hybrid + Daily 108. */
export const LES_MILLS_BLOCK_START = '2027-01-04'; // Week 1 Day 1; Jan 1-3 filler

/** Every plan is anchored to a start date; the current plan starts
 * 2027-01-01 (the foundation's first day). Days before an entry's
 * start date are simply not planned yet. */
export const FOUNDATION_START_DATE = '2027-01-01';

export function entryStartedOn(startDate: string | undefined, date: string): boolean {
  return !startDate || date >= startDate;
}
export const LES_MILLS_BLOCK_DAYS = 60; // Jan 4 .. Mar 4 2027 inclusive

/** Default plan: Daily 108 foundation (always on) + Les Mills 60-day
 * block on top, with 21 Day Fix Extreme and P90X3 queued behind it as
 * placeholders (needs import before they can be tracked). */
export function defaultPlan(now = Date.now()): Plan {
  // First-timers start with NO plan: programs are adopted explicitly
  // (planSuggestions -> addSuggestedProgram), never seeded silently.
  return {
    id: ACTIVE_PLAN_ID,
    name: 'My Plan',
    programIds: [],
    entries: [],
    userId: activeUserId(),
    createdAt: now,
    updatedAt: now
  };
}

function syncIds(plan: Plan): Plan {
  return { ...plan, programIds: plan.entries.map((e) => e.programId) };
}

/** Repair/migrate a stored plan: older plans have only programIds;
 * entries are derived (Daily 108 foundation, Les Mills active block,
 * anything else queued block). Exactly one active block when blocks
 * exist; empty and block-only plans are valid (first-run state). */
export function normalizePlan(plan: Plan, now = Date.now()): Plan {
  let entries: PlanEntry[] = Array.isArray(plan.entries) && plan.entries.length
    ? plan.entries.map((e) => ({ ...e }))
    : (plan.programIds ?? []).map((id) =>
        id === DAILY_108_PROGRAM_ID
          ? { programId: id, role: 'foundation' as const }
          : id === LES_MILLS_PROGRAM_ID
            ? { programId: id, role: 'block' as const, durationDays: LES_MILLS_BLOCK_DAYS, startDate: LES_MILLS_BLOCK_START, status: 'active' as const }
            : { programId: id, role: 'block' as const, durationDays: 30, status: 'queued' as const }
      );
  entries = entries.filter((e, i) => entries.findIndex((x) => x.programId === e.programId) === i);
  if (!entries.length) return syncIds({ ...plan, name: plan.name || 'My Plan', entries });
  // Anchor migration (see FOUNDATION_START_DATE): known demo anchors
  // (incl. the 2026-12-31 preview flip) follow the constant so
  // already-stored plans re-anchor on load.
  const foundationEntry = entries.find((e) => e.role === 'foundation' && e.programId === DAILY_108_PROGRAM_ID);
  if (foundationEntry && (!foundationEntry.startDate || foundationEntry.startDate === '2027-01-01' || foundationEntry.startDate === '2026-12-31')) {
    foundationEntry.startDate = FOUNDATION_START_DATE;
  }
  let activeSeen = false;
  for (const e of entries) {
    if (e.role !== 'block') continue;
    e.durationDays = Math.max(1, Math.round(e.durationDays ?? 30));
    if (e.status === 'completed') continue;
    if (!activeSeen) { e.status = 'active'; activeSeen = true; }
    else e.status = 'queued';
  }
  return syncIds({ ...plan, name: plan.name || 'My Plan', entries });
}

/** Resolve a route param by slug or UUID (case-insensitive). */
export function resolveProgram(programs: Program[], param: string | null | undefined): Program | null {
  if (!param) return null;
  let key = param.trim().toLowerCase();
  try {
    key = decodeURIComponent(key);
  } catch {
    /* keep raw key */
  }
  return programs.find((p) => p.slug.toLowerCase() === key || p.id.toLowerCase() === key) ?? null;
}

export function isIncluded(plan: Plan, programId: string): boolean {
  return plan.entries.some((e) => e.programId === programId);
}

export function planEntry(plan: Plan, programId: string): PlanEntry | null {
  return plan.entries.find((e) => e.programId === programId) ?? null;
}

/** All programs in the plan (foundation + blocks incl. queued/completed
 * placeholders), in entry order; unknown ids skipped. Pass the full
 * catalog so queued coming-soon placeholders resolve. */
export function includedPrograms(plan: Plan, programs: Program[]): Program[] {
  const byId = new Map(programs.map((p) => [p.id, p]));
  return plan.entries.map((e) => byId.get(e.programId)).filter((p): p is Program => !!p);
}

export function foundationEntries(plan: Plan): PlanEntry[] {
  return plan.entries.filter((e) => e.role === 'foundation');
}
export function blockEntries(plan: Plan): PlanEntry[] {
  return plan.entries.filter((e) => e.role === 'block');
}
export function activeBlockEntry(plan: Plan): PlanEntry | null {
  return plan.entries.find((e) => e.role === 'block' && e.status === 'active') ?? null;
}
export function queuedBlockEntries(plan: Plan): PlanEntry[] {
  return plan.entries.filter((e) => e.role === 'block' && e.status === 'queued');
}

/** Programs training TODAY: foundation(s) + the current block only.
 * Queued/completed blocks never show on Today or /active. */
export function currentPrograms(plan: Plan, programs: Program[]): Program[] {
  const byId = new Map(programs.map((p) => [p.id, p]));
  const active = activeBlockEntry(plan);
  return plan.entries
    .filter((e) => e.role === 'foundation' || (active && e.programId === active.programId))
    .map((e) => byId.get(e.programId))
    .filter((p): p is Program => !!p);
}

function defaultEntryFor(program: Program, plan: Plan): PlanEntry {
  if (program.slug === 'daily-108' || program.kind === 'custom') return { programId: program.id, role: 'foundation' };
  const hasActive = !!activeBlockEntry(plan);
  return {
    programId: program.id,
    role: 'block',
    durationDays: program.defaultDurationDays ?? 30,
    status: hasActive ? 'queued' : 'active'
  };
}

/**
 * Toggle a program in/out of the plan. Available programs join with
 * their natural role (Daily 108 foundation, others block); coming-soon
 * programs can be QUEUED as placeholder blocks. Removing works down
 * to an empty plan. Removing the active block promotes the next queued.
 */
export function toggleProgram(plan: Plan, program: Program, now = Date.now()): Plan | null {
  const existing = planEntry(plan, program.id);
  if (!existing) {
    return syncIds({ ...plan, entries: [...plan.entries, defaultEntryFor(program, plan)], updatedAt: now });
  }
  let entries = plan.entries.filter((e) => e.programId !== program.id);
  if (existing.role === 'block' && existing.status === 'active') {
    const next = entries.find((e) => e.role === 'block' && e.status === 'queued');
    if (next) entries = entries.map((e) => (e === next ? { ...e, status: 'active' as const } : e));
  }
  return syncIds({ ...plan, entries, updatedAt: now });
}

/** Catalog goal tags (onboarding goal -> programs that serve it). */
const GOAL_TAGS: Record<string, string[]> = {
  'yoga-flow': ['flexibility', 'get-moving'],
  'tai-chi-qigong': ['flexibility', 'get-moving'],
  'yoga-with-adriene-30-days': ['flexibility', 'get-moving'],
  'leo-moves-30-minute': ['flexibility', 'get-moving'],
  'military-workouts': ['lose-fat', 'build-strength'],
  'full-body-workouts': ['general', 'build-strength', 'lose-fat'],
  'chair-seated-workouts': ['get-moving', 'flexibility'],
  'beachbody-programs': ['lose-fat', 'build-strength'],
  'hasfit-workouts': ['get-moving', 'flexibility'],
  'caroline-girvan-workouts': ['build-strength', 'lose-fat'],
  'befit-30-day-six-pack-abs': ['lose-fat', 'build-strength'],
  '30-day-calisthenics': ['build-strength', 'lose-fat', 'get-moving'],
  darebee: ['build-strength', 'general'],
  'les-mills-combat-hybrid': ['lose-fat'],
  '21-day-fix-extreme': ['lose-fat'],
  'p90x3-deluxe': ['lose-fat', 'build-strength'],
  'tabata-challenges': ['lose-fat'],
  'fitness-blender-workouts': ['general', 'lose-fat'],
  'jordan-yeoh-workouts': ['build-strength', 'lose-fat'],
  'zuzka-light-workouts': ['lose-fat'],
  'delauer-30-minute-workouts': ['lose-fat', 'build-strength']
};

const GOAL_LABELS: Record<string, string> = {
  'get-moving': 'get moving gently',
  'lose-fat': 'lose fat',
  'build-strength': 'build strength',
  flexibility: 'flexibility & mobility',
  general: 'general fitness'
};

export interface PlanSuggestion {
  program: Program;
  tag: string;
  rationale: string;
  matchedTracks?: number;
  totalTracks?: number;
}

/**
 * First-run suggestions for programs NOT yet in the plan:
 * - Daily 108 as an opt-in stretch goal, framed by baseline readiness
 *   (never a silent default: 108/day is spread across the day).
 * - Video/calendar programs whose catalog track titles appear in the
 *   user's scanned folder (mediaTitles = linked catalog keys), so a
 *   folder matched to the catalog suggests its programs to adopt.
 */
export function planSuggestions(opts: {
  plan: Plan;
  programs: Program[];
  level: Difficulty;
  readiness: 'no-baseline' | 'building' | 'ready';
  mediaTitles: ReadonlySet<string>;
  trackTitlesByProgram?: Readonly<Record<string, readonly string[]>>;
  prefs?: { goal?: string; activity?: string };
}): PlanSuggestion[] {
  const { plan, programs, level, readiness, mediaTitles, trackTitlesByProgram, prefs } = opts;
  const out: PlanSuggestion[] = [];
  const daily = programs.find((p) => p.slug === 'daily-108');
  if (daily && !isIncluded(plan, daily.id)) {
    out.push({
      program: daily,
      tag: 'Stretch goal',
      rationale:
        readiness === 'no-baseline'
          ? '108 of each of six exercises, spread across the day. Do your baseline fit test first so the starting point is calibrated to you.'
          : readiness === 'ready'
            ? 'Your baseline says the starting point is within reach — 108 of each, spread across the day, bouts open-ended.'
            : 'Build up to it from the basis sets in the program, spread across the day — 108 is the stretch, not day one.'
    });
  }
  const blocks: PlanSuggestion[] = [];
  const tiered: PlanSuggestion[] = [];
  const goalOnly: PlanSuggestion[] = [];
  for (const p of programs) {
    if (p.slug === 'daily-108' || isIncluded(plan, p.id)) continue;
    const titles = trackTitlesByProgram?.[p.id] ?? [];
    const matched = titles.filter((t) => mediaTitles.has(t)).length;
    if (matched > 0) {
      blocks.push({
        program: p,
        tag: 'Folder match',
        rationale: `Found ${matched} of ${titles.length} videos in your folder, mapped to the catalog. Add it as your current block.`,
        matchedTracks: matched,
        totalTracks: titles.length
      });
    } else if (p.difficulty && p.difficulty === level) {
      const yt = YOUTUBE_PROGRAM_LINKS[p.slug];
      tiered.push({
        program: p,
        tag: 'For your level',
        rationale: `Matched to your ${level} baseline from your fit test.${yt ? ' Plays on YouTube (external); calendar import coming soon.' : p.status === 'coming-soon' ? ' Calendar import coming soon — queued as a placeholder until then.' : ''}`
      });
    } else if (p.difficulty && prefs?.goal && GOAL_TAGS[p.slug]?.includes(prefs.goal)) {
      const rank: Record<string, number> = { beginner: 0, intermediate: 1, advanced: 2, expert: 3 };
      const gentle = prefs.activity === 'sedentary' || prefs.goal === 'get-moving';
      if (rank[p.difficulty] <= rank[level] + 1 && !(gentle && rank[p.difficulty] >= 2)) {
        const yt = YOUTUBE_PROGRAM_LINKS[p.slug];
        goalOnly.push({
          program: p,
          tag: 'For your goal',
          rationale: `Fits your goal: ${GOAL_LABELS[prefs.goal] ?? prefs.goal}.${yt ? ' Plays on YouTube (external); calendar import coming soon.' : p.status === 'coming-soon' ? ' Calendar import coming soon — queued as a placeholder until then.' : ''}`
        });
      }
    }
  }
  blocks.sort((a, b) => (b.matchedTracks ?? 0) - (a.matchedTracks ?? 0));
  return [...out, ...blocks, ...tiered, ...goalOnly];
}

/** Adopt a suggested program starting today: foundation and an active
 * block get startDate = today; a queued block stays unstamped until
 * the queue advances it (never starts early). */
export function addSuggestedProgram(plan: Plan, program: Program, todayKey: string, now = Date.now()): Plan {
  const withEntry = toggleProgram(plan, program, now);
  if (!withEntry) return plan;
  const entries = withEntry.entries.map((e) => {
    if (e.programId !== program.id) return e;
    if (e.role === 'foundation') return { ...e, startDate: todayKey };
    if (e.status === 'active') return { ...e, startDate: todayKey };
    return e;
  });
  return syncIds({ ...withEntry, entries });
}

/** Move an entry one step up (-1) or down (+1) — queue order for blocks.
 * Foundation entries stay ahead of blocks in display regardless. */
export function moveProgram(plan: Plan, programId: string, delta: -1 | 1, now = Date.now()): Plan | null {
  const i = plan.entries.findIndex((e) => e.programId === programId);
  const j = i + delta;
  if (i < 0 || j < 0 || j >= plan.entries.length) return null;
  const entries = [...plan.entries];
  [entries[i], entries[j]] = [entries[j], entries[i]];
  return syncIds({ ...plan, entries, updatedAt: now });
}

export function renamePlan(plan: Plan, name: string, now = Date.now()): Plan {
  const trimmed = name.trim();
  return { ...plan, name: trimmed || plan.name, updatedAt: now };
}

/** Change an entry's role. A new block queues behind the active one
 * (or becomes active if none); a new foundation drops its dates.
 * Leaving zero foundations is allowed (block-only plans are valid). */
export function setEntryRole(plan: Plan, programId: string, role: PlanRole, now = Date.now()): Plan | null {
  const entry = planEntry(plan, programId);
  if (!entry || entry.role === role) return null;
  let entries = plan.entries.map((e) => {
    if (e.programId !== programId) return e;
    if (role === 'foundation') return { programId, role };
    return {
      programId,
      role,
      durationDays: e.durationDays ?? 30,
      startDate: undefined,
      status: (activeBlockEntry(plan) ? 'queued' : 'active') as BlockStatus
    };
  });
  // If the old active block became foundation, promote next queued.
  if (entry.role === 'block' && entry.status === 'active' && role === 'foundation') {
    const next = entries.find((e) => e.role === 'block' && e.status === 'queued');
    if (next) entries = entries.map((e) => (e === next ? { ...e, status: 'active' as const } : e));
  }
  return syncIds({ ...plan, entries, updatedAt: now });
}

export function setBlockDuration(plan: Plan, programId: string, days: number, now = Date.now()): Plan | null {
  const entry = planEntry(plan, programId);
  if (!entry || entry.role !== 'block' || !Number.isFinite(days) || days < 1) return null;
  const entries = plan.entries.map((e) =>
    e.programId === programId ? { ...e, durationDays: Math.round(days) } : e
  );
  return syncIds({ ...plan, entries, updatedAt: now });
}

export function setBlockStart(plan: Plan, programId: string, startDate: string, now = Date.now()): Plan | null {
  const entry = planEntry(plan, programId);
  if (!entry || entry.role !== 'block' || !/^\d{4}-\d{2}-\d{2}$/.test(startDate)) return null;
  const entries = plan.entries.map((e) =>
    e.programId === programId ? { ...e, startDate } : e
  );
  return syncIds({ ...plan, entries, updatedAt: now });
}

// ---- Block dates -------------------------------------------------------

function parseKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}
function toKey(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export function addDaysKey(key: string, days: number): string {
  const d = parseKey(key);
  d.setDate(d.getDate() + days);
  return toKey(d);
}
/** Inclusive end: a 60-day block starting Jan 4 ends Mar 4. */
export function blockEndDate(startDate: string, durationDays: number): string {
  return addDaysKey(startDate, Math.max(1, Math.round(durationDays)) - 1);
}

export interface ProjectedBlock {
  entry: PlanEntry;
  startDate: string | null;
  endDate: string | null;
  /** True when dates are chained projection, not a set start. */
  projected: boolean;
}

/** Active + queued blocks with dates: the active block uses its set
 * start (or todayKey fallback); each queued block starts the day after
 * the previous block ends. Completed blocks are excluded. */
export function projectedBlocks(plan: Plan, todayKey: string): ProjectedBlock[] {
  const out: ProjectedBlock[] = [];
  let cursor: string | null = null;
  for (const entry of blockEntries(plan)) {
    if (entry.status === 'completed') continue;
    const duration = Math.max(1, Math.round(entry.durationDays ?? 30));
    const start: string = entry.startDate ?? cursor ?? todayKey;
    const end = blockEndDate(start, duration);
    out.push({ entry, startDate: start, endDate: end, projected: !entry.startDate });
    cursor = addDaysKey(end, 1);
  }
  return out;
}

/**
 * Complete the current block and advance the queue: active -> completed
 * (kept in the plan as history, never deleted), next queued -> active
 * starting today. Returns
 * null when there is no active block. The caller prompts first — this
 * is never automatic and loses no logged data.
 */
export function advanceBlock(plan: Plan, todayKey: string, now = Date.now()): Plan | null {
  const active = activeBlockEntry(plan);
  if (!active) return null;
  const projected = projectedBlocks(plan, todayKey);
  const nextProj = projected.find((b) => b.entry.status === 'queued');
  const entries = plan.entries.map((e) => {
    if (e.programId === active.programId) return { ...e, status: 'completed' as const };
    if (nextProj && e.programId === nextProj.entry.programId) {
      // Explicit advance starts the next block today (early or late).
      return { ...e, status: 'active' as const, startDate: todayKey };
    }
    return e;
  });
  return syncIds({ ...plan, entries, updatedAt: now });
}

/** Re-activate a completed/queued block (demotes current active to queued). */
export function reactivateBlock(plan: Plan, programId: string, todayKey: string, now = Date.now()): Plan | null {
  const entry = planEntry(plan, programId);
  if (!entry || entry.role !== 'block' || entry.status === 'active') return null;
  const entries = plan.entries.map((e) => {
    if (e.programId === programId) return { ...e, status: 'active' as const, startDate: e.startDate ?? todayKey };
    if (e.role === 'block' && e.status === 'active') return { ...e, status: 'queued' as const };
    return e;
  });
  return syncIds({ ...plan, entries, updatedAt: now });
}

export interface CombinedLoadContext {
  /** Today's calendar entry label, e.g. 'COMBAT 30 & Core Attack'. */
  calendarLabel?: string | null;
  calendarIsRest?: boolean;
  /** Daily-target total reps, e.g. 648. */
  dailyTargetTotal?: number;
}

/**
 * One-line combined daily load for the included programs, in plan order,
 * e.g. "COMBAT 30 + 648 Daily 108 reps" or "Rest day + 648 Daily 108 reps".
 */
export function combinedLoadSummary(included: Program[], ctx: CombinedLoadContext = {}): string {
  const ordered = [...included].sort((a, b) => (a.kind === 'calendar' ? 0 : 1) - (b.kind === 'calendar' ? 0 : 1));
  const parts = ordered.map((p) => {
    if (p.kind === 'calendar') {
      if (ctx.calendarIsRest) return 'Rest day';
      return ctx.calendarLabel ? ctx.calendarLabel : `${p.name} track`;
    }
    const total = ctx.dailyTargetTotal ?? 648;
    return `${total} ${p.name} reps`;
  });
  return parts.length ? parts.join(' + ') : 'No programs in plan';
}
