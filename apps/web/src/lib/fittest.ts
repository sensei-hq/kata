/** Weekly Fit Test — a standard ~15-minute check-in battery.
 * Measurements (smart-scale body composition + tape) and timed
 * performance tests, so progress is more than the scale number.
 * Pure logic only: metric catalog, due-date/streak math, trend deltas,
 * a composite Fit Score, and sparkline geometry. No medical claims —
 * the score only describes change against your own first check-in.
 */
import { shiftDateKey } from './dates';
import { parseDateKey } from './seed';

export type FitMetricKey =
  | 'weightKg' | 'bodyFatPct' | 'muscleMassKg' | 'visceralFat' | 'waterPct'
  | 'subcutaneousFatPct' | 'boneMassKg' | 'proteinPct' | 'skeletalMusclePct'
  | 'neckCm' | 'chestCm' | 'waistCm' | 'hipCm' | 'armCm' | 'armRCm' | 'thighCm' | 'thighRCm'
  | 'pushUps' | 'squats' | 'plankSec' | 'deadHangSec' | 'crunches'
  | 'burpees' | 'sitReachCm' | 'restingHr' | 'mileSec';

export interface FitMetric {
  key: FitMetricKey;
  label: string;
  unit: string;
  category: 'scale' | 'tape' | 'performance';
  /** Which direction is "improving" for the Fit Score. Neutral metrics
   * are tracked/shown but excluded from the score. */
  direction: 'higher' | 'lower' | 'neutral';
  instructions: string;
  /** Sex-specific instruction overrides (chest/hips); the base
   * instructions apply when no override matches. */
  instructionsF?: string;
  instructionsM?: string;
  /** Guided timer/counter hint for the step UI. */
  timerSec?: number;
  counter?: boolean;
  /** Suggested AMRAP target (reps) for timed counter tests. */
  target?: number;
  optional?: boolean;
  variantHint?: string;
  /** 0-based progression ladder (DR-37): index = level, 0 = entry,
   * last = top. Absent for plain measures (weight/tape/HR/mile). */
  levels?: string[];
  step: string;
  min?: number;
  max?: number;
}

export type FitSex = 'male' | 'female';

export function metricInstructions(metric: FitMetric, sex: FitSex): string {
  return sex === 'female'
    ? (metric.instructionsF ?? metric.instructions)
    : (metric.instructionsM ?? metric.instructions);
}

export const FIT_METRICS: FitMetric[] = [
  // Smart scale (manual entry from the scale app)
  { key: 'weightKg', label: 'Weight', unit: 'kg', category: 'scale', direction: 'neutral', step: '0.1', instructions: 'Weigh in first thing, same time each week, after the bathroom. Enter the scale reading.' },
  { key: 'bodyFatPct', label: 'Body fat', unit: '%', category: 'scale', direction: 'lower', step: '0.1', min: 2, max: 70, instructions: 'From your smart scale / body-composition app. Bare feet, dry soles, same conditions weekly.' },
  { key: 'muscleMassKg', label: 'Muscle mass', unit: 'kg', category: 'scale', direction: 'higher', step: '0.1', instructions: 'From your smart scale app (skeletal muscle / lean mass — use the same number every week).' },
  { key: 'visceralFat', label: 'Visceral fat', unit: 'level', category: 'scale', direction: 'lower', step: '1', min: 1, max: 60, instructions: 'Visceral fat level from your smart scale app.' },
  { key: 'waterPct', label: 'Body water', unit: '%', category: 'scale', direction: 'neutral', step: '0.1', min: 20, max: 80, instructions: 'Body water % from your smart scale app. Hydration swings this — trend matters, not one reading.' },
  { key: 'subcutaneousFatPct', label: 'Subcutaneous fat', unit: '%', category: 'scale', direction: 'lower', step: '0.1', min: 1, max: 70, instructions: 'Subcutaneous (under-skin) fat % from your smart scale app. Optional — same number weekly.' },
  { key: 'boneMassKg', label: 'Bone mass', unit: 'kg', category: 'scale', direction: 'neutral', step: '0.1', instructions: 'Bone mass from your smart scale app. Optional — mostly a trend reference.' },
  { key: 'proteinPct', label: 'Protein', unit: '%', category: 'scale', direction: 'neutral', step: '0.1', min: 5, max: 40, instructions: 'Protein % from your smart scale app. Optional.' },
  { key: 'skeletalMusclePct', label: 'Skeletal muscle', unit: '%', category: 'scale', direction: 'higher', step: '0.1', min: 10, max: 80, instructions: 'Skeletal muscle % from your smart scale app (some scales show kg — use % here for trend). Optional.' },
  // Tape measurements
  { key: 'neckCm', label: 'Neck', unit: 'cm', category: 'tape', direction: 'neutral', step: '0.5', instructions: 'Tape around the middle of the neck, just above the collarbone. Snug, not squeezing.' },
  { key: 'chestCm', label: 'Chest', unit: 'cm', category: 'tape', direction: 'neutral', step: '0.5', instructions: 'Tape around the fullest part of the chest, arms relaxed at your sides.', instructionsF: 'Tape around the fullest part of the bust, arms relaxed at your sides. Same level every week.' },
  { key: 'waistCm', label: 'Waist', unit: 'cm', category: 'tape', direction: 'lower', step: '0.5', instructions: 'Tape at navel level, relaxed, after a normal exhale. Snug, not squeezing.' },
  { key: 'hipCm', label: 'Hips', unit: 'cm', category: 'tape', direction: 'neutral', step: '0.5', instructions: 'Tape around the fullest part of the hips, feet together, stomach relaxed.', instructionsF: 'Tape around the fullest part of the hips over light clothing, feet together, stomach relaxed.', instructionsM: 'Tape around the hip bones at the level of the hip joints, feet together, stomach relaxed.' },
  { key: 'armCm', label: 'Arm — left', unit: 'cm', category: 'tape', direction: 'higher', step: '0.5', instructions: 'Upper arm at its fullest, flexed.', variantHint: 'e.g. flexed, morning' },
  { key: 'armRCm', label: 'Arm — right', unit: 'cm', category: 'tape', direction: 'higher', step: '0.5', instructions: 'Upper arm at its fullest, flexed. Same as left unless you untick “Same as left”.' },
  { key: 'thighCm', label: 'Thigh — left', unit: 'cm', category: 'tape', direction: 'neutral', step: '0.5', instructions: 'Mid-thigh, standing with weight even on both feet.', variantHint: 'e.g. standing, morning' },
  { key: 'thighRCm', label: 'Thigh — right', unit: 'cm', category: 'tape', direction: 'neutral', step: '0.5', instructions: 'Mid-thigh, standing with weight even on both feet. Same as left unless you untick “Same as left”.' },
  // Performance
  { key: 'restingHr', label: 'Resting heart rate', unit: 'bpm', category: 'performance', direction: 'lower', step: '1', min: 30, max: 130, instructions: 'First, before any exercise: seated and rested 5 quiet minutes (or before getting up). From watch/scale or count pulse 30s × 2. Later tests ask you to rest back down to this number.' },
  { key: 'pushUps', label: 'Push-ups', unit: 'reps', category: 'performance', direction: 'higher', step: '1', timerSec: 60, counter: true, target: 20, instructions: 'Max good-form reps in 1 minute at your selected level. Chest to a fist-height from the floor, full lockout. Rest in plank if needed — clock keeps running.', levels: ['Incline', 'Knee', 'Standard', 'Decline', 'Pike', 'Handstand (wall)', 'One-arm'] },
  { key: 'squats', label: 'Squats', unit: 'reps', category: 'performance', direction: 'higher', step: '1', timerSec: 60, counter: true, target: 30, instructions: 'Max bodyweight squats in 1 minute. Hips below knees, stand fully tall each rep.', levels: ['Assisted (chair)', 'Bodyweight', 'Goblet', 'Split squat', 'Bulgarian split', 'Pistol assisted', 'Pistol'] },
  { key: 'plankSec', label: 'Plank hold', unit: 'sec', category: 'performance', direction: 'higher', step: '1', timerSec: 0, instructions: 'Forearm plank, straight line head to heels. Timer runs until form breaks (hips sag/pike) — stop it there.', levels: ['Knee plank', 'Full plank', 'Long-lever plank', 'Plank shoulder taps', 'Single-arm plank'] },
  { key: 'deadHangSec', label: 'Dead hang', unit: 'sec', category: 'performance', direction: 'higher', step: '1', timerSec: 0, instructions: 'Hang from a bar, straight arms, feet off the floor. Stop when grip gives out. Skip if no bar.', variantHint: 'e.g. overhand / neutral grip', levels: ['Dead hang', 'Scapular pull', 'Active hang', 'Chin-up hold', 'One-arm hang'] },
  { key: 'crunches', label: 'Crunches', unit: 'reps', category: 'performance', direction: 'higher', step: '1', timerSec: 60, counter: true, target: 25, instructions: 'Max crunches in 1 minute. Shoulder blades clear the floor each rep, hands across chest.', levels: ['Dead bug', 'Crunches', 'V-ups', 'Hanging knee raises', 'Hanging leg raises'] },
  { key: 'burpees', label: 'Burpees', unit: 'reps', category: 'performance', direction: 'higher', step: '1', timerSec: 60, counter: true, target: 12, optional: true, instructions: 'Optional finisher: max burpees in 1 minute. Chest to floor, jump (or step) up. Skip freely.', variantHint: 'e.g. full / step-back', levels: ['Walkout', 'Step-back burpee', 'Jump-back burpee', 'Full burpee', 'Hand-release burpee', 'Tuck-jump burpee'] },
  { key: 'sitReachCm', label: 'Sit & reach', unit: 'cm', category: 'performance', direction: 'higher', step: '0.5', instructions: 'Sit, legs straight, reach toward/past your toes. Record cm short of toes as negative, past toes as positive. Best of 2, no bouncing.', levels: ['To shins', 'To ankles', 'Touch toes', 'Past toes'] },
  { key: 'mileSec', label: '1-mile walk/run', unit: 'sec', category: 'performance', direction: 'lower', step: '1', timerSec: 0, optional: true, instructions: 'Optional: time for 1 mile, walk or run — same route/mode weekly. Use the timer or enter mm:ss (e.g. 17:00).', variantHint: 'indoor / outdoor · treadmill speed mph · walk / jog / run' }
];

export const FIT_METRIC_BY_KEY = new Map(FIT_METRICS.map((m) => [m.key, m]));

export interface FitTiming {
  startedAt: number;
  stoppedAt: number;
}

export interface FitCheckIn {
  id: string;
  userId: string;
  createdAt: number;
  updatedAt: number;
  day: string; // YYYY-MM-DD
  values: Partial<Record<FitMetricKey, number>>;
  /** Start/stop wall-clock times for timed tests (holds + AMRAP). */
  timings?: Partial<Record<FitMetricKey, FitTiming>>;
  /** Selected progression level per exercise metric (DR-37, 0-based). */
  levels?: Partial<Record<FitMetricKey, number>>;
  /** Heart rate after each exercise (bpm), taken during recovery. */
  postHr?: Partial<Record<FitMetricKey, number>>;
  /** Variant notes per metric (push-up type, which arm, …). */
  variants?: Partial<Record<FitMetricKey, string>>;
  notes?: string;
  /** True on the first-ever check-in: the baseline capability that
   * every later check-in's stages are measured against. */
  baseline?: boolean;
}

/** The baseline check-in: earliest by day (then creation order). */
export type Daily108Readiness = 'no-baseline' | 'building' | 'ready';

/** How the Daily 108 stretch goal should be framed for a first-timer:
 * no baseline yet, still building up to the starting point, or ready
 * (push-up/squat 1-minute baselines clear the bar). */
export function daily108Readiness(baseline: FitCheckIn | null): Daily108Readiness {
  if (!baseline) return 'no-baseline';
  const v = baseline.values;
  return (v.pushUps ?? 0) >= 15 && (v.squats ?? 0) >= 25 ? 'ready' : 'building';
}

export type CapabilityLevel = 'beginner' | 'intermediate' | 'advanced' | 'expert';

/** Capability tier for program matching (mirrors content.programs.difficulty).
 * No baseline assumes beginner; thresholds ride on the 1-minute
 * push-up/squat tests plus a 60s dead hang for expert pull work. */
export function capabilityLevel(baseline: FitCheckIn | null): CapabilityLevel {
  if (!baseline) return 'beginner';
  const v = baseline.values;
  const push = v.pushUps ?? 0;
  const squat = v.squats ?? 0;
  if (push >= 40 && (v.deadHangSec ?? 0) >= 60) return 'expert';
  if (push >= 30 && squat >= 45) return 'advanced';
  if (push >= 15 && squat >= 25) return 'intermediate';
  return 'beginner';
}

export type PlanDirection = 'up' | 'hold' | 'down';

/** Weekly direction answer nudges the suggested tier one step. */
export function effectiveLevel(level: CapabilityLevel, direction?: PlanDirection): CapabilityLevel {
  const order: CapabilityLevel[] = ['beginner', 'intermediate', 'advanced', 'expert'];
  const i = order.indexOf(level);
  const j = direction === 'up' ? Math.min(order.length - 1, i + 1) : direction === 'down' ? Math.max(0, i - 1) : i;
  return order[j];
}

export function baselineCheckIn(checkIns: FitCheckIn[]): FitCheckIn | null {
  return sortCheckIns(checkIns)[0] ?? null;
}

export interface FitSettings {
  id: string; // 'fit-test'
  userId: string;
  createdAt: number;
  updatedAt: number;
  /** 0=Sunday .. 6=Saturday. Default Saturday. */
  dueWeekday: number;
  /** Weekly reassessment answer for the check-in in directionForId. */
  direction?: PlanDirection;
  directionForId?: string;
}

export function defaultFitSettings(userId: string, now = Date.now()): FitSettings {
  return { id: 'fit-test', userId, createdAt: now, updatedAt: now, dueWeekday: 6 };
}

export function sortCheckIns(checkIns: FitCheckIn[]): FitCheckIn[] {
  return [...checkIns].sort((a, b) => a.day.localeCompare(b.day) || a.createdAt - b.createdAt);
}

/** Most recent due-weekday on or before `today` (YYYY-MM-DD). */
export function mostRecentDueDate(today: string, dueWeekday: number): string {
  const dow = parseDateKey(today).getDay();
  const back = (dow - dueWeekday + 7) % 7;
  return shiftDateKey(today, -back);
}

export function nextDueDate(today: string, dueWeekday: number): string {
  return shiftDateKey(mostRecentDueDate(today, dueWeekday), 7);
}

export interface FitDueInfo {
  due: boolean;
  /** The due date that is outstanding (or the upcoming one). */
  dueDate: string;
  lastCheckInDay: string | null;
  /** Consecutive weekly check-ins, counting the current cycle when done. */
  streak: number;
}

/** Due when no check-in exists on/after the most recent due date.
 * A first-ever check-in is always due (baseline day). */
export function fitDueInfo(checkIns: FitCheckIn[], today: string, dueWeekday: number): FitDueInfo {
  const sorted = sortCheckIns(checkIns);
  const last = sorted[sorted.length - 1] ?? null;
  const recentDue = mostRecentDueDate(today, dueWeekday);
  const due = !last || last.day < recentDue;
  // Streak: walk due-weeks backwards; a week counts when a check-in
  // falls in [dueDate, dueDate+6]. The current (possibly unfinished)
  // week doesn't break the streak until its due date passes undone —
  // i.e. start from this week's due date if done, else last week's.
  let streak = 0;
  let cursor = due ? shiftDateKey(recentDue, -7) : recentDue;
  const days = new Set(sorted.map((c) => c.day));
  const hasInWeek = (dueDate: string) => {
    for (let i = 0; i < 7; i++) if (days.has(shiftDateKey(dueDate, i))) return true;
    return false;
  };
  while (hasInWeek(cursor)) {
    streak += 1;
    cursor = shiftDateKey(cursor, -7);
  }
  return {
    due,
    dueDate: due ? recentDue : nextDueDate(today, dueWeekday),
    lastCheckInDay: last?.day ?? null,
    streak
  };
}

export interface MetricTrend {
  key: FitMetricKey;
  points: { day: string; value: number }[];
  first: number | null;
  last: number | null;
  previous: number | null;
  deltaFirst: number | null;
  deltaLast: number | null;
  /** Signed improvement vs first, % (positive = improving). Null when
   * neutral direction or not enough data. Capped at ±30 for scoring. */
  improvementPct: number | null;
}

export function metricTrend(checkIns: FitCheckIn[], key: FitMetricKey): MetricTrend {
  const points = sortCheckIns(checkIns)
    .filter((c) => typeof c.values[key] === 'number')
    .map((c) => ({ day: c.day, value: c.values[key] as number }));
  const first = points[0]?.value ?? null;
  const last = points[points.length - 1]?.value ?? null;
  const previous = points.length > 1 ? points[points.length - 2].value : null;
  const metric = FIT_METRIC_BY_KEY.get(key);
  let improvementPct: number | null = null;
  if (metric && metric.direction !== 'neutral' && first !== null && last !== null && points.length > 1 && first !== 0) {
    const raw = ((last - first) / Math.abs(first)) * 100;
    const signed = metric.direction === 'higher' ? raw : -raw;
    improvementPct = Math.max(-30, Math.min(30, signed));
  }
  return {
    key,
    points,
    first,
    last,
    previous,
    deltaFirst: first !== null && last !== null && points.length > 1 ? last - first : null,
    deltaLast: previous !== null && last !== null ? last - previous : null,
    improvementPct
  };
}

export interface FitScore {
  /** 0..100. 50 = exactly your first check-in; above = improving. */
  score: number;
  /** Metrics that fed the score. */
  metricsUsed: FitMetricKey[];
  explanation: string;
}

/** Composite Fit Score vs the FIRST check-in: each scored metric's
 * % improvement (capped ±30) is averaged, then mapped 50 + avg×(50/30)
 * so +30% everywhere = 100 and −30% = 0. Needs ≥2 check-ins and ≥1
 * scored metric present in both first and latest; otherwise null.
 * Deliberately simple and self-referential — not a medical measure. */
export function fitScore(checkIns: FitCheckIn[]): FitScore | null {
  const sorted = sortCheckIns(checkIns);
  if (sorted.length < 2) return null;
  const used: FitMetricKey[] = [];
  let sum = 0;
  for (const metric of FIT_METRICS) {
    if (metric.direction === 'neutral') continue;
    const trend = metricTrend(sorted, metric.key);
    if (trend.improvementPct === null) continue;
    // Both endpoints must exist (trend guarantees ≥2 points).
    used.push(metric.key);
    sum += trend.improvementPct;
  }
  if (used.length === 0) return null;
  const avg = sum / used.length;
  const score = Math.round(Math.max(0, Math.min(100, 50 + avg * (50 / 30))));
  return {
    score,
    metricsUsed: used,
    explanation:
      `50 is your first check-in. Each of ${used.length} metric${used.length === 1 ? '' : 's'} ` +
      `contributes its % improvement since then (capped at ±30%), averaged — ` +
      `so the score only ever compares you to past you.`
  };
}

/** My Chibi stage suggestion factoring the Fit Score into the
 * weight-based suggestion: a strong score (≥65) nudges one stage up,
 * a slipping one (≤35) one down. Manual override still always wins
 * (enforced by the avatar logic in App). */
export function stageWithFitScore(weightStage: number | null, score: number | null): number | null {
  if (weightStage === null) return null;
  if (score === null) return weightStage;
  const nudged = score >= 65 ? weightStage + 1 : score <= 35 ? weightStage - 1 : weightStage;
  return Math.max(1, Math.min(5, nudged));
}

/** Sparkline polyline points in a w×h box (y flipped). Flat series
 * renders as a midline; a single point centers. */
export function sparklinePoints(values: number[], w = 96, h = 28, pad = 3): string {
  if (values.length === 0) return '';
  if (values.length === 1) return `${w / 2},${h / 2}`;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min;
  return values
    .map((v, i) => {
      const x = pad + (i / (values.length - 1)) * (w - pad * 2);
      const y = span === 0 ? h / 2 : h - pad - ((v - min) / span) * (h - pad * 2);
      return `${Math.round(x * 10) / 10},${Math.round(y * 10) / 10}`;
    })
    .join(' ');
}

export function formatFitValue(key: FitMetricKey, value: number): string {
  if (key === 'mileSec') {
    const m = Math.floor(value / 60);
    const s = Math.round(value % 60);
    return `${m}:${String(s).padStart(2, '0')}`;
  }
  const metric = FIT_METRIC_BY_KEY.get(key);
  const rounded = Math.round(value * 10) / 10;
  return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)}${metric ? ` ${metric.unit}` : ''}`;
}
