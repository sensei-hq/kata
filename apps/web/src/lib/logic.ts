/** Pure totals / basis logic — unit-tested, no DOM or storage. */
import type { SessionRecord, SessionStatus, TrackingMode } from './types';
import { DAILY_108 } from './seed';

export { dateKey, addDays, shiftDateKey, formatDay } from './dates';

export function formatClock(ts: number): string {
  return new Date(ts).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

export function formatDuration(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const mm = h > 0 ? String(m).padStart(2, '0') : String(m);
  return `${h > 0 ? h + ':' : ''}${mm}:${String(r).padStart(2, '0')}`;
}

/** New basis after a stop-correction.
 * planned: doneSets × round(reps/doneSets)
 * open:    sets × round(reps/sets)  (sets asked at stop so a spread-out
 *          total doesn't poison the basis)
 * Returns null when nothing was done (basis unchanged). */
export function basisFromCorrection(
  _mode: TrackingMode,
  totalReps: number,
  setsCount: number
): { basisSets: number; basisReps: number } | null {
  if (totalReps <= 0) return null;
  const sets = Math.max(1, Math.floor(setsCount) || 1);
  return { basisSets: sets, basisReps: Math.max(1, Math.round(totalReps / sets)) };
}

export interface DayTotals {
  perExercise: Record<string, number>;
  total: number;
  target: number;
  percent: number; // 0..100, capped display value is caller's choice
}

/** Daily 108 totals for one local day. Partial days just report their %. */
export function dayTotals(sessions: SessionRecord[], day: string): DayTotals {
  const perExercise: Record<string, number> = {};
  for (const e of DAILY_108) perExercise[e.id] = 0;
  let total = 0;
  for (const s of sessions) {
    if (s.kind !== 'daily108' || s.day !== day || !s.exerciseId) continue;
    const reps = s.actualReps ?? 0;
    perExercise[s.exerciseId] = (perExercise[s.exerciseId] ?? 0) + reps;
    total += reps;
  }
  const target = DAILY_108.reduce((a, e) => a + e.target, 0);
  return { perExercise, total, target, percent: target ? (total / target) * 100 : 0 };
}

export interface VideoClassification {
  status: SessionStatus;
  /** 0..100 when duration (or content end) is known, else null. */
  completionPct: number | null;
}

/** Classify a Les Mills session by video position at stop.
 * Completed when position reaches the workout's content end (learned
 * contentEndSec — trainer-advice/credits tail is skippable) or 95% of
 * duration. Unknown duration with no content end cannot prove completion,
 * so it classifies partial and the UI asks the user. */
export function classifyVideoCompletion(
  positionSec: number | null | undefined,
  durationSec: number | null | undefined,
  contentEndSec?: number | null
): VideoClassification {
  const pos = Number.isFinite(positionSec) ? Math.max(0, positionSec as number) : 0;
  const dur = Number.isFinite(durationSec) && (durationSec as number) > 0 ? (durationSec as number) : null;
  const end = Number.isFinite(contentEndSec) && (contentEndSec as number) > 0 ? (contentEndSec as number) : null;
  const pct = dur ? Math.min(100, Math.max(0, (pos / dur) * 100)) : end ? Math.min(100, (pos / end) * 100) : null;
  if (end !== null && pos >= end) return { status: 'completed', completionPct: pct };
  if (dur !== null && pos >= dur * 0.95) return { status: 'completed', completionPct: pct };
  return { status: 'partial', completionPct: pct };
}

/** Effective status; records logged before status existed count completed. */
export function sessionStatus(s: SessionRecord): SessionStatus {
  return s.status ?? 'completed';
}

/** Set of trackIds completed (not merely attempted) on a given day. */
export function completedTrackIds(sessions: SessionRecord[], day: string): Set<string> {
  const done = new Set<string>();
  for (const s of sessions) {
    if (s.kind === 'lesmills' && s.day === day && s.trackId && sessionStatus(s) === 'completed') {
      done.add(s.trackId);
    }
  }
  return done;
}

export type MascotSpeechState = 'rest' | 'not-started' | 'in-progress' | 'all-done';

const MASCOT_LINES: Record<MascotSpeechState, string[]> = {
  rest: [
    'Rest is training too.',
    'Breathe easy — recovery counts.',
    'A quiet day makes tomorrow stronger.'
  ],
  'not-started': [
    'One small set gets us rolling!',
    'Ready? Start tiny, finish proud.',
    'Your first rep is the hardest — let’s go!'
  ],
  'in-progress': [
    'Nice rhythm — keep it rolling!',
    'Look at you go. One set at a time!',
    'Halfway heroes keep showing up!',
    'Almost there — finish with a smile!'
  ],
  'all-done': [
    'All done — incredible work!',
    'You did it! Time to celebrate!',
    'Full day, full heart. Amazing!'
  ]
};

/**
 * Deterministic mascot speech for a day/state. The same inputs always
 * return the same line, so re-renders never flicker; different days can
 * rotate through the warm lines. In-progress lines also advance by
 * progress tier (<25, <50, <75, >=75 percent).
 */
export function mascotSpeech(day: string, state: MascotSpeechState, percent = 0): string {
  const lines = MASCOT_LINES[state];
  if (state === 'in-progress') {
    const tier = percent >= 75 ? 3 : percent >= 50 ? 2 : percent >= 25 ? 1 : 0;
    return lines[tier];
  }
  let hash = 0;
  const key = `${day}:${state}`;
  for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  return lines[hash % lines.length];
}

/** Latest partial session per trackId on a day (completed tracks excluded). */
export function partialTrackSessions(
  sessions: SessionRecord[],
  day: string
): Map<string, SessionRecord> {
  const done = completedTrackIds(sessions, day);
  const partial = new Map<string, SessionRecord>();
  for (const s of sessions) {
    if (s.kind !== 'lesmills' || s.day !== day || !s.trackId) continue;
    if (done.has(s.trackId) || sessionStatus(s) !== 'partial') continue;
    const prev = partial.get(s.trackId);
    if (!prev || s.endTs > prev.endTs) partial.set(s.trackId, s);
  }
  return partial;
}
