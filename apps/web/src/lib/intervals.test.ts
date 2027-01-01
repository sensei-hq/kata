import { describe, expect, it } from 'vitest';
import { INTERVAL_PRESETS, intervalTotalSec, normalizeIntervalConfig, phaseAt, type IntervalConfig } from './intervals';

const tabata = INTERVAL_PRESETS['tabata'].config;

describe('interval presets + totals', () => {
  it('tabata is 20/10 x8 with 10s prep = 240s total', () => {
    expect(tabata).toEqual({ workSec: 20, restSec: 10, rounds: 8, prepSec: 10 });
    expect(intervalTotalSec(tabata)).toBe(240);
  });
  it('emom has no rest between rounds', () => {
    expect(intervalTotalSec(INTERVAL_PRESETS['emom'].config)).toBe(10 + 10 * 60);
  });
  it('normalize clamps out-of-range values', () => {
    expect(normalizeIntervalConfig({ workSec: 1, restSec: -5, rounds: 0, prepSec: 99 })).toEqual({
      workSec: 5, restSec: 0, rounds: 1, prepSec: 30
    });
  });
});

describe('phaseAt', () => {
  it('prep counts down before round 1 work', () => {
    expect(phaseAt(0, tabata)).toMatchObject({ phase: 'prep', round: 1, phaseLeftSec: 10 });
    expect(phaseAt(9, tabata)).toMatchObject({ phase: 'prep', phaseLeftSec: 1 });
  });
  it('work phases run 20s in round 1', () => {
    expect(phaseAt(10, tabata)).toMatchObject({ phase: 'work', round: 1, phaseLeftSec: 20 });
    expect(phaseAt(29, tabata)).toMatchObject({ phase: 'work', round: 1, phaseLeftSec: 1 });
  });
  it('rest follows work except after the last round', () => {
    expect(phaseAt(30, tabata)).toMatchObject({ phase: 'rest', round: 1, phaseLeftSec: 10 });
    expect(phaseAt(40, tabata)).toMatchObject({ phase: 'work', round: 2, phaseLeftSec: 20 });
    expect(phaseAt(239, tabata)).toMatchObject({ phase: 'work', round: 8, phaseLeftSec: 1 });
  });
  it('done at and past the total', () => {
    expect(phaseAt(240, tabata)).toMatchObject({ phase: 'done', round: 8, phaseLeftSec: 0 });
    expect(phaseAt(9999, tabata).phase).toBe('done');
  });
  it('zero-rest config rolls straight into the next round', () => {
    const emom: IntervalConfig = { workSec: 60, restSec: 0, rounds: 10, prepSec: 0 };
    expect(phaseAt(65, emom)).toMatchObject({ phase: 'work', round: 2, phaseLeftSec: 55 });
  });
});
