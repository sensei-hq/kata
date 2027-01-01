/** Pure Today / Week / Month plan-view logic — no DOM or storage.
 *
 * A day in the one active plan is the foundation (Daily 108: six
 * exercises, 108 each) plus the current block's scheduled track(s)
 * (Les Mills). Summaries here feed the unified Today checklist, the
 * Week cards and the Month grid, so all three read the same truth.
 *
 * Overall day % weights each checklist item equally: every foundation
 * exercise contributes its capped fraction (reps/108, max 1) and every
 * block track contributes 1 when completed, 0.5 when partial. A rest
 * day (or no block scheduled) is foundation-only; with no foundation
 * included it is block-only.
 */
import { addDays, dateKey, shiftDateKey } from './dates';
import { completedTrackIds, dayTotals, partialTrackSessions } from './logic';
import { DAILY_108, DAILY_TARGET_TOTAL, parseDateKey, type ScheduleDay, type Track } from './seed';
import type { SessionRecord } from './types';

export type BlockStatus = 'none' | 'rest' | 'scheduled' | 'partial' | 'done';

export interface FoundationExerciseSummary {
  id: string;
  name: string;
  reps: number;
  target: number;
  /** 0..100, uncapped (over-target days can exceed 100). */
  percent: number;
  done: boolean;
}

export interface BlockTrackSummary {
  track: Track;
  status: 'scheduled' | 'partial' | 'done';
  /** Latest partial session for this track, when status is partial. */
  partialSession: SessionRecord | null;
  /** Sequential tracks unlock in order: true while an earlier track
   * on the same day is not completed yet. */
  locked: boolean;
}

export interface DayPlanSummary {
  date: string;
  isToday: boolean;
  isPast: boolean;
  isFuture: boolean;
  foundationIncluded: boolean;
  blockIncluded: boolean;
  foundation: {
    exercises: FoundationExerciseSummary[];
    totalReps: number;
    target: number;
    /** 0..100 uncapped. */
    percent: number;
    doneCount: number;
  };
  block: {
    scheduleDay: ScheduleDay | null;
    label: string | null;
    isFiller: boolean;
    isRest: boolean;
    tracks: BlockTrackSummary[];
    doneCount: number;
    partialCount: number;
    status: BlockStatus;
    /** Single-glyph status for small month cells. */
    glyph: string;
  };
  /** 0..100, item-weighted (see header). */
  overallPercent: number;
  allDone: boolean;
}

export interface SummarizeDayOptions {
  date: string;
  today: string;
  scheduleDay: ScheduleDay | null;
  sessions: SessionRecord[];
  foundationIncluded: boolean;
  blockIncluded: boolean;
}

export function blockGlyph(status: BlockStatus): string {
  switch (status) {
    case 'done': return '✓';
    case 'partial': return '◐';
    case 'scheduled': return '▶';
    case 'rest': return '·';
    default: return '';
  }
}

export function summarizeDay(opts: SummarizeDayOptions): DayPlanSummary {
  const { date, today, scheduleDay, sessions } = opts;
  const totals = dayTotals(sessions, date);
  const exercises: FoundationExerciseSummary[] = DAILY_108.map((def) => {
    const reps = totals.perExercise[def.id] ?? 0;
    return {
      id: def.id,
      name: def.name,
      reps,
      target: def.target,
      percent: def.target ? (reps / def.target) * 100 : 0,
      done: reps >= def.target
    };
  });

  const doneIds = completedTrackIds(sessions, date);
  const partials = partialTrackSessions(sessions, date);
  const scheduleTracks = scheduleDay?.tracks ?? [];
  const tracks: BlockTrackSummary[] = scheduleTracks.map((track, i) => {
    const done = doneIds.has(track.id);
    const partialSession = done ? null : (partials.get(track.id) ?? null);
    return {
      track,
      status: done ? 'done' : partialSession ? 'partial' : 'scheduled',
      partialSession,
      locked: scheduleTracks.slice(0, i).some((t) => !doneIds.has(t.id))
    };
  });
  const blockDone = tracks.filter((t) => t.status === 'done').length;
  const blockPartial = tracks.filter((t) => t.status === 'partial').length;
  const isRest = !!scheduleDay?.isRest;
  const blockStatus: BlockStatus = !opts.blockIncluded || !scheduleDay
    ? 'none'
    : isRest || tracks.length === 0
      ? 'rest'
      : blockDone === tracks.length
        ? 'done'
        : blockPartial > 0 || blockDone > 0
          ? 'partial'
          : 'scheduled';

  // Item-weighted overall: foundation exercises + block tracks.
  let earned = 0;
  let items = 0;
  if (opts.foundationIncluded) {
    for (const e of exercises) {
      earned += Math.min(1, e.target ? e.reps / e.target : 0);
      items += 1;
    }
  }
  if (opts.blockIncluded) {
    for (const t of tracks) {
      earned += t.status === 'done' ? 1 : t.status === 'partial' ? 0.5 : 0;
      items += 1;
    }
  }
  const overallPercent = items ? (earned / items) * 100 : 0;

  return {
    date,
    isToday: date === today,
    isPast: date < today,
    isFuture: date > today,
    foundationIncluded: opts.foundationIncluded,
    blockIncluded: opts.blockIncluded,
    foundation: {
      exercises,
      totalReps: totals.total,
      target: DAILY_TARGET_TOTAL,
      percent: totals.percent,
      doneCount: exercises.filter((e) => e.done).length
    },
    block: {
      scheduleDay,
      label: scheduleDay?.label ?? null,
      isFiller: !!scheduleDay?.isFiller,
      isRest,
      tracks,
      doneCount: blockDone,
      partialCount: blockPartial,
      status: blockStatus,
      glyph: blockGlyph(blockStatus)
    },
    overallPercent,
    allDone: items > 0 && earned >= items
  };
}

/** Monday (YYYY-MM-DD) of the Mon–Sun week containing `date`. */
export function mondayOf(date: string): string {
  const d = parseDateKey(date);
  const dow = (d.getDay() + 6) % 7; // Mon=0 .. Sun=6
  return dateKey(addDays(d, -dow));
}

/** The seven Mon–Sun date keys of the week containing `anchor`. */
export function weekDates(anchor: string): string[] {
  const mon = mondayOf(anchor);
  return Array.from({ length: 7 }, (_, i) => shiftDateKey(mon, i));
}

export interface MonthCell {
  date: string;
  inMonth: boolean;
}

/** Mon–Sun week rows covering a month (month is 1..12). Adjacent-month
 * days pad the first/last weeks so every row has seven cells; they are
 * flagged inMonth=false for muted rendering. */
export function monthGrid(year: number, month: number): MonthCell[][] {
  const first = dateKey(new Date(year, month - 1, 1));
  const last = dateKey(new Date(year, month, 0));
  const start = mondayOf(first);
  const rows: MonthCell[][] = [];
  let cursor = start;
  // Whole weeks until the week containing the month's last day is done.
  while (cursor <= last) {
    const row: MonthCell[] = Array.from({ length: 7 }, (_, i) => {
      const date = shiftDateKey(cursor, i);
      return { date, inMonth: date.slice(0, 7) === first.slice(0, 7) };
    });
    rows.push(row);
    cursor = shiftDateKey(cursor, 7);
  }
  return rows;
}

/** Shift a YYYY-MM month key by n months. */
export function shiftMonthKey(monthKey: string, n: number): string {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function monthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

export interface MonthSummary {
  /** Days in the month up to and including today (adherence base). */
  elapsedDays: number;
  /** Mean overall day % across elapsed days, 0..100. */
  adherencePercent: number;
  /** Mean foundation % (capped at 100/day) across elapsed days. */
  foundationPercent: number;
  foundationReps: number;
  /** Block days (with tracks) fully completed, elapsed only. */
  blockDaysDone: number;
  /** Block days with tracks scheduled, elapsed only. */
  blockDaysScheduled: number;
  blockTracksDone: number;
  blockTracksTotal: number;
}

/** Month adherence from per-day summaries of that month only.
 * Future days never drag the score down: only days <= today count. */
export function summarizeMonth(days: DayPlanSummary[], today: string): MonthSummary {
  const elapsed = days.filter((d) => d.date <= today);
  const n = elapsed.length;
  const mean = (xs: number[]) => (n ? xs.reduce((a, x) => a + x, 0) / n : 0);
  const blockDays = elapsed.filter((d) => d.block.tracks.length > 0);
  return {
    elapsedDays: n,
    adherencePercent: mean(elapsed.map((d) => d.overallPercent)),
    foundationPercent: mean(elapsed.map((d) => Math.min(100, d.foundation.percent))),
    foundationReps: elapsed.reduce((a, d) => a + d.foundation.totalReps, 0),
    blockDaysDone: blockDays.filter((d) => d.block.status === 'done').length,
    blockDaysScheduled: blockDays.length,
    blockTracksDone: elapsed.reduce((a, d) => a + d.block.doneCount, 0),
    blockTracksTotal: elapsed.reduce((a, d) => a + d.block.tracks.length, 0)
  };
}
