/** Surya Namaskar — the full 12-stage round.
 * The current chibi loop only shows a couple of poses; this guide is the
 * source of truth for the sequence until the 12-stage animation lands.
 * Reference Jerry shared: https://www.youtube.com/watch?v=G53X3goOuOg
 * (linked out from the guide, never embedded/copied). */

export type BreathCue = 'inhale' | 'exhale' | 'hold';

export interface SuryaStage {
  /** 1..12 */
  n: number;
  sanskrit: string;
  english: string;
  breath: BreathCue;
  cue: string;
  /** Stages 4 and 9 are the lunge — lead leg alternates each round. */
  leadLeg?: boolean;
}

export const SURYA_STAGES: SuryaStage[] = [
  { n: 1, sanskrit: 'Pranamasana', english: 'Prayer pose', breath: 'exhale', cue: 'Stand tall, palms together at the heart, settle the breath.' },
  { n: 2, sanskrit: 'Hasta Uttanasana', english: 'Raised arms pose', breath: 'inhale', cue: 'Arms sweep overhead, gentle backbend, gaze up.' },
  { n: 3, sanskrit: 'Padahastasana', english: 'Hand-to-foot pose', breath: 'exhale', cue: 'Fold forward from the hips, hands toward feet, knees soft.' },
  { n: 4, sanskrit: 'Ashwa Sanchalanasana', english: 'Equestrian lunge', breath: 'inhale', cue: 'Step one leg back, knee down, chest open, look forward.', leadLeg: true },
  { n: 5, sanskrit: 'Dandasana', english: 'Plank (transition)', breath: 'hold', cue: 'Other leg back into plank — straight line, core braced.' },
  { n: 6, sanskrit: 'Ashtanga Namaskara', english: 'Eight-limbed salute', breath: 'exhale', cue: 'Knees, chest and chin lower; hips stay lifted.' },
  { n: 7, sanskrit: 'Bhujangasana', english: 'Cobra pose', breath: 'inhale', cue: 'Slide forward and lift the chest, elbows soft, shoulders down.' },
  { n: 8, sanskrit: 'Parvatasana', english: 'Mountain / downward dog', breath: 'exhale', cue: 'Hips up and back, long spine, heels reaching down.' },
  { n: 9, sanskrit: 'Ashwa Sanchalanasana', english: 'Equestrian lunge, other leg', breath: 'inhale', cue: 'Step the other foot forward between the hands, chest open.', leadLeg: true },
  { n: 10, sanskrit: 'Padahastasana', english: 'Hand-to-foot pose', breath: 'exhale', cue: 'Back foot steps up, fold forward, head toward knees.' },
  { n: 11, sanskrit: 'Hasta Uttanasana', english: 'Raised arms pose', breath: 'inhale', cue: 'Rise up, arms overhead, gentle backbend.' },
  { n: 12, sanskrit: 'Pranamasana', english: 'Prayer pose', breath: 'exhale', cue: 'Palms return to the heart. One round complete.' }
];

export const SURYA_REFERENCE_URL = 'https://www.youtube.com/watch?v=G53X3goOuOg';

/** Wrap a 0-based stage index into 0..11 (step-through navigation). */
export function wrapStage(index: number): number {
  const n = SURYA_STAGES.length;
  return ((index % n) + n) % n;
}

/** Which leg leads the lunge stages on a given round (1-based rounds
 * alternate, so both sides work evenly across a set). */
export function leadLegForRound(round: number): 'right' | 'left' {
  return round % 2 === 1 ? 'right' : 'left';
}
