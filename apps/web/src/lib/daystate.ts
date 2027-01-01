/** Day state language — one consistent color/background vocabulary for
 * Today / Week / Month / Les Mills calendar / History.
 *
 * States are never color-only: every state carries a glyph + label, and
 * filler / rest / today are modifiers layered on top of the base state.
 * CSS classes: `state-<state>` (+ `is-filler`, `is-rest`, `is-today`).
 *
 * Priority (first match wins):
 *   done      — everything planned is complete (sage fill, ✓)
 *   partial   — some progress, not finished (amber gradient, ◐);
 *               a past partial stays partial, never "missed"
 *   missed    — past day with zero progress (soft rose, ○) — kind,
 *               not alarming: the day just slipped by
 *   rest      — block rest day, today/future (mist/sage muted, ☾);
 *               foundation still counts, so a past rest day with zero
 *               foundation is `missed` + `is-rest` (rose tint, ☾)
 *   future    — ahead of today, nothing logged (faint, ·)
 *   scheduled — today, nothing logged yet (neutral, ▶)
 */
import type { DayPlanSummary } from './planviews';

export type DayState = 'done' | 'partial' | 'missed' | 'rest' | 'future' | 'scheduled';

export interface DayStateInfo {
  state: DayState;
  glyph: string;
  label: string;
  /** e.g. "state-partial is-filler is-today" */
  className: string;
  isFiller: boolean;
  isRest: boolean;
  isToday: boolean;
}

export const DAY_STATE_LEGEND: { state: DayState | 'filler' | 'today'; glyph: string; label: string }[] = [
  { state: 'done', glyph: '✓', label: 'done' },
  { state: 'partial', glyph: '◐', label: 'partial' },
  { state: 'rest', glyph: '☾', label: 'rest' },
  { state: 'missed', glyph: '○', label: 'slipped by' },
  { state: 'scheduled', glyph: '▶', label: 'scheduled' },
  { state: 'future', glyph: '·', label: 'future' },
  { state: 'filler', glyph: '◆', label: 'filler' },
  { state: 'today', glyph: '◎', label: 'today' }
];

const GLYPHS: Record<DayState, string> = {
  done: '✓',
  partial: '◐',
  missed: '○',
  rest: '☾',
  future: '·',
  scheduled: '▶'
};

const LABELS: Record<DayState, string> = {
  done: 'Done',
  partial: 'Partial',
  missed: 'Slipped by',
  rest: 'Rest day',
  future: 'Coming up',
  scheduled: 'Scheduled'
};

/** Classify a combined foundation+block day summary. */
export function dayState(summary: DayPlanSummary): DayStateInfo {
  const isFiller = summary.block.isFiller;
  const isRest = summary.block.isRest;
  const progressed = summary.overallPercent > 0;
  let state: DayState;
  if (summary.allDone) state = 'done';
  else if (progressed && !summary.isFuture) state = 'partial';
  else if (summary.isPast) state = 'missed';
  else if (isRest) state = 'rest';
  else if (summary.isFuture) state = 'future';
  else state = 'scheduled';
  // A future day with pre-logged progress reads as partial-in-advance
  // only once it arrives; until then it stays faint "coming up" unless
  // fully done (handled above).
  const glyph = isRest && (state === 'rest' || state === 'missed') ? '☾' : GLYPHS[state];
  const label = isRest && state === 'missed' ? 'Rest day — foundation slipped by' : LABELS[state];
  return {
    state,
    glyph,
    label,
    className: [
      `state-${state}`,
      isFiller ? 'is-filler' : '',
      isRest ? 'is-rest' : '',
      summary.isToday ? 'is-today' : ''
    ].filter(Boolean).join(' '),
    isFiller,
    isRest,
    isToday: summary.isToday
  };
}

/** History rows: a session is done or partial; same classes/glyphs. */
export function sessionState(status: 'completed' | 'partial' | undefined): DayStateInfo {
  const state: DayState = status === 'partial' ? 'partial' : 'done';
  return {
    state,
    glyph: GLYPHS[state],
    label: LABELS[state],
    className: `state-${state}`,
    isFiller: false,
    isRest: false,
    isToday: false
  };
}
