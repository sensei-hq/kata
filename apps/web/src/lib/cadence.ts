/** Rep cadence for Daily 108 activity sessions: the animation loop is
 * the metronome. One cycle = animation play + a learned gap pause;
 * completing a loop counts one rep. When the user stops and corrects
 * the count, the gap rescales (counted/actual) so the next session's
 * pace matches their real cadence: slower actual -> wider gap.
 * Surya uses the same shape per stage, with full 12-stage cycles as
 * the counted unit. Pure functions; App owns the clocks and state. */

/** Default pause between animation loops, seconds. */
export const DEFAULT_GAP_SEC = 1;
export const MIN_GAP_SEC = 0.25;
export const MAX_GAP_SEC = 30;
/** Extra pause after each planned set, seconds. */
export const SET_REST_SEC = 10;
/** Default hold per stage (multi-stage exercises), seconds. */
export const DEFAULT_STAGE_SEC = 4;
/** Back-compat alias (Surya was the first staged exercise). */
export const SURYA_STAGE_SEC = DEFAULT_STAGE_SEC;

/** Approximate seconds per animation loop, by Daily 108 exercise. */
const ANIM_SEC: Record<string, number> = {
  'surya-namaskar': SURYA_STAGE_SEC,
  'push-ups': 2,
  squats: 2,
  lunges: 2.5,
  'pull-ups': 3,
  abs: 2
};

export function animSecFor(exerciseId: string): number {
  return ANIM_SEC[exerciseId] ?? 2;
}

export interface RepCadence {
  animSec: number;
  gapSec: number;
  /** Planned reps per set; Infinity in open mode (no set rests). */
  repsPerSet: number;
  restSec: number;
}

export interface RepPosition {
  /** Completed animation loops (reps counted by the clock). */
  reps: number;
  setIndex: number;
  repInSet: number;
  phase: 'anim' | 'gap' | 'rest';
  /** Seconds until the current phase segment ends. */
  secLeft: number;
}

export function repPosition(elapsedSec: number, c: RepCadence): RepPosition {
  const t = Math.max(0, elapsedSec);
  const cycle = c.animSec + c.gapSec;
  if (!Number.isFinite(c.repsPerSet)) {
    const repInSet = Math.floor(t / cycle);
    const offset = t - repInSet * cycle;
    return offset < c.animSec
      ? { reps: repInSet, setIndex: 0, repInSet, phase: 'anim', secLeft: c.animSec - offset }
      : { reps: repInSet + 1, setIndex: 0, repInSet, phase: 'gap', secLeft: cycle - offset };
  }
  const setTotal = c.repsPerSet * cycle + c.restSec;
  const setIndex = Math.floor(t / setTotal);
  const within = t - setIndex * setTotal;
  const setSpan = c.repsPerSet * cycle;
  if (within >= setSpan) {
    return {
      reps: (setIndex + 1) * c.repsPerSet,
      setIndex,
      repInSet: c.repsPerSet,
      phase: 'rest',
      secLeft: setTotal - within
    };
  }
  const repInSet = Math.floor(within / cycle);
  const offset = within - repInSet * cycle;
  const base = setIndex * c.repsPerSet;
  return offset < c.animSec
    ? { reps: base + repInSet, setIndex, repInSet, phase: 'anim', secLeft: c.animSec - offset }
    : { reps: base + repInSet + 1, setIndex, repInSet, phase: 'gap', secLeft: cycle - offset };
}

export interface StagePosition {
  /** Completed full rounds (all stages). */
  cycles: number;
  stageIdx: number;
  phase: 'stage' | 'gap';
  secLeft: number;
}

/** Generic staged-exercise position: stages advance with a gap between
 * each; one cycle = one full round through every stage. */
export function stagePosition(elapsedSec: number, stageCount: number, stageSec: number, gapSec: number): StagePosition {
  const t = Math.max(0, elapsedSec);
  const count = Math.max(1, stageCount);
  const stageCycle = stageSec + gapSec;
  const round = count * stageCycle;
  const cycles = Math.floor(t / round);
  const within = t - cycles * round;
  const rawIdx = Math.floor(within / stageCycle);
  const stageIdx = Math.min(count - 1, rawIdx);
  const offset = within - rawIdx * stageCycle;
  return offset < stageSec
    ? { cycles, stageIdx, phase: 'stage', secLeft: stageSec - offset }
    : { cycles, stageIdx, phase: 'gap', secLeft: stageCycle - offset };
}

export type SuryaPosition = StagePosition;

/** Surya specialization (12 stages) — kept for existing callers/tests. */
export function suryaPosition(elapsedSec: number, stageSec: number, gapSec: number): StagePosition {
  return stagePosition(elapsedSec, 12, stageSec, gapSec);
}

/** Rescale the learned gap after a stop correction: counted loops vs
 * the user's actual reps. Slower than counted -> wider gap. Clamped;
 * zero counts leave the gap unchanged. */
export function nextGapSec(gapSec: number, counted: number, actual: number): number {
  if (counted <= 0 || actual <= 0) return gapSec;
  const scaled = gapSec * (counted / actual);
  return Math.round(Math.min(MAX_GAP_SEC, Math.max(MIN_GAP_SEC, scaled)) * 100) / 100;
}
