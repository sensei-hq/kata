import { describe, expect, it } from 'vitest';
import { dayState, sessionState } from './daystate';
import { buildLesMillsSchedule } from './seed';
import { summarizeDay } from './planviews';
import type { SessionRecord } from './types';

const byDate = new Map(buildLesMillsSchedule().map((d) => [d.date, d]));
let seq = 0;
function sess(patch: Partial<SessionRecord>): SessionRecord {
  seq += 1;
  return {
    id: `s${seq}`, userId: 'local-jerry', createdAt: seq, updatedAt: seq,
    kind: 'daily108', day: '2027-01-05', startTs: seq * 1000, endTs: seq * 1000 + 500,
    pauses: [], timezone: 'America/Chicago', elapsedSec: 60, title: 'x', status: 'completed',
    ...patch
  };
}
function state(date: string, sessions: SessionRecord[] = [], today = '2027-01-05') {
  return dayState(summarizeDay({
    date, today, scheduleDay: byDate.get(date) ?? null, sessions,
    foundationIncluded: true, blockIncluded: true
  }));
}
const fullFoundation = (day: string) =>
  ['surya-namaskar', 'push-ups', 'squats', 'lunges', 'pull-ups', 'abs'].map((exerciseId) =>
    sess({ day, exerciseId, actualReps: 108 }));

describe('dayState', () => {
  it('today with nothing logged is scheduled, with progress is partial', () => {
    expect(state('2027-01-05').state).toBe('scheduled');
    expect(state('2027-01-05').glyph).toBe('▶');
    const p = state('2027-01-05', [sess({ exerciseId: 'push-ups', actualReps: 12 })]);
    expect(p.state).toBe('partial');
    expect(p.className).toContain('state-partial');
    expect(p.className).toContain('is-today');
  });

  it('past zero-progress is missed (kind), past partial stays partial', () => {
    expect(state('2027-01-04').state).toBe('missed');
    expect(state('2027-01-04').glyph).toBe('○');
    const p = state('2027-01-04', [sess({ day: '2027-01-04', exerciseId: 'abs', actualReps: 20 })]);
    expect(p.state).toBe('partial');
  });

  it('future is faint, rest day carries the moon', () => {
    expect(state('2027-01-06').state).toBe('future');
    // Sun 2027-01-10 is a rest day; viewed from the Friday before.
    const rest = state('2027-01-10', [], '2027-01-08');
    expect(rest.state).toBe('rest');
    expect(rest.glyph).toBe('☾');
    expect(rest.className).toContain('is-rest');
  });

  it('past rest day with zero foundation is missed + is-rest, moon kept', () => {
    const s = state('2027-01-03', [], '2027-01-05'); // filler rest Sunday
    expect(s.state).toBe('missed');
    expect(s.glyph).toBe('☾');
    expect(s.className).toContain('is-rest');
    expect(s.className).toContain('is-filler');
  });

  it('all done wins over everything, filler modifier preserved', () => {
    const filler = byDate.get('2027-01-01')!; // COMBAT 30 filler
    const sessions = [
      ...fullFoundation('2027-01-01'),
      sess({ day: '2027-01-01', kind: 'lesmills', trackId: filler.tracks[0].id, title: 'COMBAT 30' })
    ];
    const s = state('2027-01-01', sessions, '2027-01-05');
    expect(s.state).toBe('done');
    expect(s.glyph).toBe('✓');
    expect(s.className).toContain('is-filler');
  });

  it('sessionState maps completed/partial/absent', () => {
    expect(sessionState('completed').state).toBe('done');
    expect(sessionState(undefined).state).toBe('done');
    expect(sessionState('partial').state).toBe('partial');
  });
});
