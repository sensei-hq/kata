import { describe, expect, it } from 'vitest';
import { buildLesMillsSchedule } from './seed';
import { blockGlyph, mondayOf, monthGrid, shiftMonthKey, summarizeDay, summarizeMonth, weekDates } from './planviews';
import type { SessionRecord } from './types';

const schedule = buildLesMillsSchedule();
const byDate = new Map(schedule.map((d) => [d.date, d]));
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
function summary(date: string, sessions: SessionRecord[] = [], today = '2027-01-05') {
  return summarizeDay({
    date, today, scheduleDay: byDate.get(date) ?? null, sessions,
    foundationIncluded: true, blockIncluded: true
  });
}

describe('summarizeDay', () => {
  it('combines foundation exercises and block tracks for a two-track day', () => {
    // Tue 2027-01-05: HIIT: Power + Inner Warrior.
    const day = byDate.get('2027-01-05')!;
    expect(day.tracks.map((t) => t.title)).toEqual(['HIIT: Power', 'Inner Warrior']);
    const s = summary('2027-01-05', [
      sess({ exerciseId: 'push-ups', actualReps: 108 }),
      sess({ exerciseId: 'abs', actualReps: 54 }),
      sess({ kind: 'lesmills', trackId: day.tracks[0].id, title: 'HIIT: Power' })
    ]);
    expect(s.foundation.totalReps).toBe(162);
    expect(s.foundation.percent).toBeCloseTo(25);
    expect(s.foundation.doneCount).toBe(1);
    expect(s.block.doneCount).toBe(1);
    expect(s.block.status).toBe('partial'); // one of two done
    expect(s.block.glyph).toBe('◐');
    expect(s.block.tracks[1].locked).toBe(false); // first done unlocks second
    // Items: push-ups 1 + abs 0.5 + track1 1 = 2.5 of 8.
    expect(s.overallPercent).toBeCloseTo(31.25);
    expect(s.allDone).toBe(false);
    expect(s.isToday).toBe(true);
  });

  it('locks later tracks and reports partial sessions', () => {
    const day = byDate.get('2027-01-05')!;
    const partial = sess({ kind: 'lesmills', trackId: day.tracks[0].id, status: 'partial', completionPct: 40 });
    const s = summary('2027-01-05', [partial]);
    expect(s.block.tracks[0].status).toBe('partial');
    expect(s.block.tracks[0].partialSession?.id).toBe(partial.id);
    expect(s.block.tracks[1].locked).toBe(true);
    expect(s.block.partialCount).toBe(1);
    // Partial track earns half an item of 8.
    expect(s.overallPercent).toBeCloseTo(6.25);
  });

  it('rest and filler days carry the right status/glyph', () => {
    const rest = summary('2027-01-03'); // Sunday filler rest
    expect(rest.block.isRest).toBe(true);
    expect(rest.block.isFiller).toBe(true);
    expect(rest.block.glyph).toBe('·');
    const filler = summary('2027-01-01'); // COMBAT 30 filler
    expect(filler.block.isFiller).toBe(true);
    expect(filler.block.status).toBe('scheduled');
    expect(filler.block.glyph).toBe('▶');
    const outside = summary('2027-06-01');
    expect(outside.block.status).toBe('none');
    expect(outside.block.glyph).toBe('');
  });

  it('all-done needs every exercise and track; over-target caps per item', () => {
    const day = byDate.get('2027-01-04')!; // COMBAT 30
    const sessions = [
      ...['surya-namaskar', 'push-ups', 'squats', 'lunges', 'pull-ups', 'abs'].map((id) =>
        sess({ day: '2027-01-04', exerciseId: id, actualReps: id === 'abs' ? 200 : 108 })
      ),
      sess({ day: '2027-01-04', kind: 'lesmills', trackId: day.tracks[0].id })
    ];
    const s = summary('2027-01-04', sessions);
    expect(s.foundation.percent).toBeGreaterThan(100); // uncapped display value
    expect(s.overallPercent).toBe(100); // capped per item
    expect(s.allDone).toBe(true);
    expect(s.block.glyph).toBe('✓');
  });

  it('excluded foundation/block drop out of the overall', () => {
    const day = byDate.get('2027-01-04')!;
    const done = [sess({ day: '2027-01-04', kind: 'lesmills', trackId: day.tracks[0].id })];
    const blockOnly = summarizeDay({
      date: '2027-01-04', today: '2027-01-05', scheduleDay: day, sessions: done,
      foundationIncluded: false, blockIncluded: true
    });
    expect(blockOnly.overallPercent).toBe(100);
    const foundationOnly = summarizeDay({
      date: '2027-01-04', today: '2027-01-05', scheduleDay: day, sessions: done,
      foundationIncluded: true, blockIncluded: false
    });
    expect(foundationOnly.overallPercent).toBe(0);
    expect(foundationOnly.block.status).toBe('none');
  });

  it('glyphs map every status', () => {
    expect(blockGlyph('done')).toBe('✓');
    expect(blockGlyph('partial')).toBe('◐');
    expect(blockGlyph('scheduled')).toBe('▶');
    expect(blockGlyph('rest')).toBe('·');
    expect(blockGlyph('none')).toBe('');
  });
});

describe('week/month grids', () => {
  it('week is Mon–Sun containing the anchor', () => {
    expect(mondayOf('2027-01-01')).toBe('2026-12-28'); // Friday filler
    expect(weekDates('2027-01-05')).toEqual([
      '2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07',
      '2027-01-08', '2027-01-09', '2027-01-10'
    ]);
    expect(weekDates('2027-01-10')[0]).toBe('2027-01-04'); // Sunday belongs to prior Mon
  });

  it('month grid pads adjacent days and flags in-month', () => {
    const jan = monthGrid(2027, 1); // Jan 1 2027 is a Friday
    expect(jan[0].map((c) => c.date)).toEqual([
      '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31',
      '2027-01-01', '2027-01-02', '2027-01-03'
    ]);
    expect(jan[0].filter((c) => c.inMonth)).toHaveLength(3);
    expect(jan.flat().filter((c) => c.inMonth)).toHaveLength(31);
    expect(jan.every((row) => row.length === 7)).toBe(true);
    const feb = monthGrid(2027, 2);
    expect(feb.flat().filter((c) => c.inMonth)).toHaveLength(28);
  });

  it('shiftMonthKey crosses years', () => {
    expect(shiftMonthKey('2027-01', -1)).toBe('2026-12');
    expect(shiftMonthKey('2027-12', 1)).toBe('2028-01');
    expect(shiftMonthKey('2027-03', 2)).toBe('2027-05');
  });
});

describe('summarizeMonth', () => {
  it('adherence counts elapsed days only', () => {
    const days = ['2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04'].map((d) =>
      summary(d, d === '2027-01-01' ? [sess({ day: d, exerciseId: 'abs', actualReps: 648 })] : [], '2027-01-02')
    );
    const m = summarizeMonth(days, '2027-01-02');
    expect(m.elapsedDays).toBe(2);
    expect(m.foundationReps).toBe(648);
    // Jan 1: abs capped 1 of 7 items (6 exercises + COMBAT 30) ≈ 14.3%; Jan 2: 0.
    expect(m.adherencePercent).toBeCloseTo(100 / 7 / 2, 1);
    expect(m.blockDaysScheduled).toBe(2); // filler COMBAT 30 + 45
    expect(m.blockDaysDone).toBe(0);
    expect(m.blockTracksTotal).toBe(2);
  });

  it('empty/future month is zero, not NaN', () => {
    const m = summarizeMonth([summary('2027-03-01', [], '2027-01-02')], '2027-01-02');
    expect(m.elapsedDays).toBe(0);
    expect(m.adherencePercent).toBe(0);
    expect(m.foundationPercent).toBe(0);
  });
});
