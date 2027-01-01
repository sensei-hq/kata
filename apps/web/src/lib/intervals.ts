/** On/off interval timer logic (Tabata & friends): presets, clamped
 * configs, and phase math shared by the timer component and logs. */

export interface IntervalConfig {
  workSec: number;
  restSec: number;
  rounds: number;
  prepSec: number;
}

export interface IntervalPreset {
  label: string;
  description: string;
  config: IntervalConfig;
}

export const INTERVAL_PRESETS: Record<string, IntervalPreset> = {
  tabata: {
    label: 'Tabata',
    description: '20s work / 10s rest × 8',
    config: { workSec: 20, restSec: 10, rounds: 8, prepSec: 10 }
  },
  hiit: {
    label: 'HIIT',
    description: '40s work / 20s rest × 10',
    config: { workSec: 40, restSec: 20, rounds: 10, prepSec: 10 }
  },
  sprint: {
    label: 'Sprint',
    description: '20s work / 40s rest × 8',
    config: { workSec: 20, restSec: 40, rounds: 8, prepSec: 10 }
  },
  emom: {
    label: 'EMOM',
    description: '60s rounds, no rest × 10',
    config: { workSec: 60, restSec: 0, rounds: 10, prepSec: 10 }
  },
  cardio: {
    label: 'Cardio',
    description: '30s work / 15s rest × 12',
    config: { workSec: 30, restSec: 15, rounds: 12, prepSec: 10 }
  }
};

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(v) || lo));

export function normalizeIntervalConfig(c: Partial<IntervalConfig>): IntervalConfig {
  return {
    workSec: clamp(c.workSec ?? 20, 5, 300),
    restSec: clamp(c.restSec ?? 10, 0, 300),
    rounds: clamp(c.rounds ?? 8, 1, 99),
    prepSec: clamp(c.prepSec ?? 10, 0, 30)
  };
}

/** Prep + rounds×work + (rounds−1)×rest (no rest after the last round). */
export function intervalTotalSec(c: IntervalConfig): number {
  const n = normalizeIntervalConfig(c);
  return n.prepSec + n.rounds * n.workSec + Math.max(0, n.rounds - 1) * n.restSec;
}

export type IntervalPhase = 'prep' | 'work' | 'rest' | 'done';

export interface IntervalPhaseState {
  phase: IntervalPhase;
  /** 1-based current round (prep counts as round 1). */
  round: number;
  /** Seconds elapsed inside the current phase. */
  phaseElapsedSec: number;
  /** Seconds left in the current phase (0 when done). */
  phaseLeftSec: number;
  elapsedSec: number;
  totalSec: number;
}

export function phaseAt(elapsedSec: number, config: IntervalConfig): IntervalPhaseState {
  const c = normalizeIntervalConfig(config);
  const totalSec = intervalTotalSec(c);
  const t = Math.max(0, elapsedSec);
  if (t >= totalSec) {
    return { phase: 'done', round: c.rounds, phaseElapsedSec: 0, phaseLeftSec: 0, elapsedSec: t, totalSec };
  }
  if (t < c.prepSec) {
    return { phase: 'prep', round: 1, phaseElapsedSec: t, phaseLeftSec: c.prepSec - t, elapsedSec: t, totalSec };
  }
  const inRounds = t - c.prepSec;
  const cycle = c.workSec + c.restSec;
  const idx = Math.floor(inRounds / cycle);
  const within = inRounds - idx * cycle;
  if (within < c.workSec) {
    return { phase: 'work', round: idx + 1, phaseElapsedSec: within, phaseLeftSec: c.workSec - within, elapsedSec: t, totalSec };
  }
  return { phase: 'rest', round: idx + 1, phaseElapsedSec: within - c.workSec, phaseLeftSec: c.restSec - (within - c.workSec), elapsedSec: t, totalSec };
}
