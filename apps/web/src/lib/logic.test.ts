import { describe, expect, it } from 'vitest';
import { basisFromCorrection, classifyVideoCompletion, completedTrackIds, dayTotals, formatDuration, mascotSpeech, partialTrackSessions } from './logic';
import { dateKey, shiftDateKey } from './dates';
import { LOCAL_USER_ID, type SessionRecord } from './types';

function session(p: Partial<SessionRecord>): SessionRecord {
  return {
    id: 'x',
    userId: LOCAL_USER_ID,
    createdAt: 0,
    updatedAt: 0,
    kind: 'daily108',
    day: '2027-01-01',
    startTs: 0,
    endTs: 1,
    pauses: [],
    timezone: 'America/Chicago',
    elapsedSec: 60,
    title: 't',
    ...p
  };
}

describe('basisFromCorrection', () => {
  it('planned: 32 reps over 3 ticked sets -> 3x11', () => {
    expect(basisFromCorrection('planned', 32, 3)).toEqual({ basisSets: 3, basisReps: 11 });
  });
  it('open capacity: 6 in 1 set -> 1x6', () => {
    expect(basisFromCorrection('open', 6, 1)).toEqual({ basisSets: 1, basisReps: 6 });
  });
  it('open spread: 24 over 4 sets -> 4x6 (basis not poisoned)', () => {
    expect(basisFromCorrection('open', 24, 4)).toEqual({ basisSets: 4, basisReps: 6 });
  });
  it('zero reps leaves basis unchanged', () => {
    expect(basisFromCorrection('planned', 0, 3)).toBeNull();
  });
});

describe('dayTotals', () => {
  const sessions = [
    session({ id: '1', exerciseId: 'pull-ups', actualReps: 12 }),
    session({ id: '2', exerciseId: 'pull-ups', actualReps: 6 }),
    session({ id: '3', exerciseId: 'abs', actualReps: 36 }),
    session({ id: '4', exerciseId: 'abs', actualReps: 108, day: '2027-01-02' }),
    session({ id: '5', kind: 'lesmills', trackId: '2027-01-01:0:combat-30' })
  ];
  it('sums per exercise for the day only', () => {
    const t = dayTotals(sessions, '2027-01-01');
    expect(t.perExercise['pull-ups']).toBe(18);
    expect(t.perExercise['abs']).toBe(36);
    expect(t.total).toBe(54);
    expect(t.target).toBe(648);
    expect(t.percent).toBeCloseTo(8.33, 1);
  });
  it('partial day reports its percent, no debt concept', () => {
    expect(dayTotals(sessions, '2027-01-03').percent).toBe(0);
  });
  it('completedTrackIds filters by day', () => {
    expect([...completedTrackIds(sessions, '2027-01-01')]).toEqual(['2027-01-01:0:combat-30']);
    expect(completedTrackIds(sessions, '2027-01-02').size).toBe(0);
  });
});

describe('dates', () => {
  it('dateKey is local and zero-padded', () => {
    expect(dateKey(new Date(2027, 0, 4))).toBe('2027-01-04');
  });
  it('shiftDateKey crosses months', () => {
    expect(shiftDateKey('2027-01-31', 1)).toBe('2027-02-01');
    expect(shiftDateKey('2027-03-01', -1)).toBe('2027-02-28');
  });
  it('formatDuration', () => {
    expect(formatDuration(65)).toBe('1:05');
    expect(formatDuration(3661)).toBe('1:01:01');
  });
});

describe('classifyVideoCompletion', () => {
  it('halfway is partial with pct', () => {
    expect(classifyVideoCompletion(900, 1800)).toEqual({ status: 'partial', completionPct: 50 });
  });
  it('95% threshold completes (credits tail skippable)', () => {
    expect(classifyVideoCompletion(1710, 1800).status).toBe('completed');
    expect(classifyVideoCompletion(1709, 1800).status).toBe('partial');
  });
  it('learned contentEndSec completes before 95%', () => {
    const c = classifyVideoCompletion(1600, 1800, 1580);
    expect(c.status).toBe('completed');
    expect(c.completionPct).toBeCloseTo(88.9, 1);
    expect(classifyVideoCompletion(1500, 1800, 1580).status).toBe('partial');
  });
  it('unknown duration: partial, pct null unless content end known', () => {
    expect(classifyVideoCompletion(900, 0)).toEqual({ status: 'partial', completionPct: null });
    expect(classifyVideoCompletion(900, NaN)).toEqual({ status: 'partial', completionPct: null });
    expect(classifyVideoCompletion(1600, null, 1580).status).toBe('completed');
  });
  it('clamps pct and handles junk position', () => {
    expect(classifyVideoCompletion(9999, 1800).completionPct).toBe(100);
    expect(classifyVideoCompletion(undefined, 1800)).toEqual({ status: 'partial', completionPct: 0 });
  });
});

describe('mascotSpeech', () => {
  it('is deterministic for the same day and state', () => {
    expect(mascotSpeech('2027-01-01', 'not-started')).toBe(
      mascotSpeech('2027-01-01', 'not-started')
    );
    expect(mascotSpeech('2027-01-03', 'rest')).toBe(mascotSpeech('2027-01-03', 'rest'));
  });
  it('varies in-progress encouragement by progress tier', () => {
    const lines = [0, 25, 50, 75].map((pct) => mascotSpeech('2027-01-01', 'in-progress', pct));
    expect(new Set(lines).size).toBe(4);
  });
  it('has distinct rest, not-started, and all-done lines', () => {
    expect(mascotSpeech('2027-01-03', 'rest')).toMatch(/rest|recovery|quiet/i);
    expect(mascotSpeech('2027-01-01', 'not-started')).not.toBe(
      mascotSpeech('2027-01-01', 'all-done', 100)
    );
  });
});

describe('partial vs completed tracks', () => {
  const sessions = [
    session({ id: 'p1', kind: 'lesmills', trackId: 't1', status: 'partial', completionPct: 50, endTs: 10 }),
    session({ id: 'p2', kind: 'lesmills', trackId: 't1', status: 'partial', completionPct: 70, endTs: 20 }),
    session({ id: 'c1', kind: 'lesmills', trackId: 't2', status: 'completed' }),
    session({ id: 'legacy', kind: 'lesmills', trackId: 't3' }) // pre-status = completed
  ];
  it('completedTrackIds excludes partial, includes legacy', () => {
    expect([...completedTrackIds(sessions, '2027-01-01')].sort()).toEqual(['t2', 't3']);
  });
  it('partialTrackSessions returns latest partial per track', () => {
    const m = partialTrackSessions(sessions, '2027-01-01');
    expect(m.get('t1')?.id).toBe('p2');
    expect(m.has('t2')).toBe(false);
  });
});
