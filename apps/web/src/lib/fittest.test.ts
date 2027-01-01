import { describe, expect, it } from 'vitest';
import {
  baselineCheckIn, defaultFitSettings, FIT_METRIC_BY_KEY, FIT_METRICS, fitDueInfo, fitScore, metricInstructions, metricTrend, mostRecentDueDate, sparklinePoints,
  capabilityLevel, daily108Readiness, effectiveLevel, stageWithFitScore, type FitCheckIn
} from './fittest';

let seq = 0;
function checkIn(day: string, values: FitCheckIn['values']): FitCheckIn {
  seq += 1;
  return { id: `f${seq}`, userId: 'local-jerry', createdAt: seq, updatedAt: seq, day, values };
}

describe('fit test due dates', () => {
  it('mostRecentDueDate finds the last Sunday (default)', () => {
    // 2027-01-06 is a Wednesday; last Sunday was 2027-01-03.
    expect(mostRecentDueDate('2027-01-06', 0)).toBe('2027-01-03');
    expect(mostRecentDueDate('2027-01-03', 0)).toBe('2027-01-03');
    expect(mostRecentDueDate('2027-01-06', 6)).toBe('2027-01-02'); // Saturday
  });

  it('first check-in is always due; done this cycle is not', () => {
    expect(fitDueInfo([], '2027-01-06', 0).due).toBe(true);
    const done = fitDueInfo([checkIn('2027-01-04', {})], '2027-01-06', 0);
    expect(done.due).toBe(false);
    expect(done.dueDate).toBe('2027-01-10');
    const stale = fitDueInfo([checkIn('2026-12-28', {})], '2027-01-06', 0);
    expect(stale.due).toBe(true);
    expect(stale.dueDate).toBe('2027-01-03');
  });

  it('streak counts consecutive weekly cycles, current unfinished week forgiven', () => {
    const history = [
      checkIn('2026-12-20', {}), // Sun
      checkIn('2026-12-27', {}), // Sun
      checkIn('2027-01-03', {})  // Sun
    ];
    expect(fitDueInfo(history, '2027-01-06', 0).streak).toBe(3);
    // Next week, due again but not yet done: streak still 3 until done/missed.
    const next = fitDueInfo(history, '2027-01-11', 0);
    expect(next.due).toBe(true);
    expect(next.streak).toBe(3);
    // A gap breaks it.
    const gapped = [checkIn('2026-12-20', {}), checkIn('2027-01-03', {})];
    expect(fitDueInfo(gapped, '2027-01-06', 0).streak).toBe(1);
  });
  it('default due weekday is Saturday', () => {
    expect(defaultFitSettings('u1', 1000).dueWeekday).toBe(6);
    // Jan 1 2027 (Fri) baseline done -> next due is Sat Jan 2.
    const done = fitDueInfo([checkIn('2027-01-01', {})], '2027-01-01', 6);
    expect(done.due).toBe(false);
    expect(done.dueDate).toBe('2027-01-02');
    expect(fitDueInfo([checkIn('2027-01-01', {})], '2027-01-02', 6).due).toBe(true);
  });
});

describe('fit score', () => {
  it('needs two check-ins', () => {
    expect(fitScore([])).toBeNull();
    expect(fitScore([checkIn('2027-01-03', { pushUps: 10 })])).toBeNull();
  });

  it('50 at baseline, rises with improvement, neutral metrics excluded', () => {
    const base = checkIn('2027-01-03', { pushUps: 10, bodyFatPct: 30, weightKg: 90 });
    const same = checkIn('2027-01-10', { pushUps: 10, bodyFatPct: 30, weightKg: 88 });
    expect(fitScore([base, same])?.score).toBe(50);
    const better = checkIn('2027-01-17', { pushUps: 13, bodyFatPct: 27, weightKg: 88 });
    const score = fitScore([base, better])!;
    // pushUps +30% (capped), bodyFat −10% → +10; avg +20 → 50+33=83.
    expect(score.score).toBe(83);
    expect(score.metricsUsed).toEqual(expect.arrayContaining(['pushUps', 'bodyFatPct']));
    expect(score.metricsUsed).not.toContain('weightKg');
  });

  it('metricTrend deltas and capped improvement', () => {
    const trend = metricTrend([
      checkIn('2027-01-03', { plankSec: 30 }),
      checkIn('2027-01-10', { plankSec: 45 }),
      checkIn('2027-01-17', { plankSec: 60 })
    ], 'plankSec');
    expect(trend.deltaFirst).toBe(30);
    expect(trend.deltaLast).toBe(15);
    expect(trend.improvementPct).toBe(30); // +100% capped
  });

  it('stageWithFitScore nudges within 1..5', () => {
    expect(stageWithFitScore(2, 70)).toBe(3);
    expect(stageWithFitScore(5, 90)).toBe(5);
    expect(stageWithFitScore(2, 30)).toBe(1);
    expect(stageWithFitScore(2, 50)).toBe(2);
    expect(stageWithFitScore(null, 90)).toBeNull();
    expect(stageWithFitScore(3, null)).toBe(3);
  });

  it('sparkline geometry', () => {
    expect(sparklinePoints([])).toBe('');
    expect(sparklinePoints([5])).toBe('48,14');
    expect(sparklinePoints([1, 2, 3], 96, 28, 3)).toBe('3,25 48,14 93,3');
    expect(sparklinePoints([2, 2], 96, 28, 3)).toBe('3,14 93,14');
  });
});

describe('baseline check-in', () => {
  it('is the earliest check-in by day (the capability baseline)', () => {
    expect(baselineCheckIn([])).toBeNull();
    const later = checkIn('2027-01-08', {});
    const first = checkIn('2027-01-01', {});
    expect(baselineCheckIn([later, first])?.id).toBe(first.id);
    expect(baselineCheckIn([first, later])?.id).toBe(first.id);
  });
});

describe('measurement catalog', () => {
  it('has neck/hips and bilateral arm/thigh keys', () => {
    const keys = FIT_METRICS.map((m) => m.key);
    expect(keys).toContain('neckCm');
    expect(keys).toContain('hipCm');
    expect(keys).toContain('armCm');
    expect(keys).toContain('armRCm');
    expect(keys).toContain('thighCm');
    expect(keys).toContain('thighRCm');
  });
  it('sex-aware instructions for chest', () => {
    const chest = FIT_METRIC_BY_KEY.get('chestCm')!;
    expect(metricInstructions(chest, 'female')).not.toBe(metricInstructions(chest, 'male'));
    expect(metricInstructions(chest, 'male')).toContain('fullest part of the chest');
    const waist = FIT_METRIC_BY_KEY.get('waistCm')!;
    expect(metricInstructions(waist, 'female')).toBe(metricInstructions(waist, 'male'));
  });
});

describe('daily108Readiness', () => {
  it('no baseline check-in yet', () => {
    expect(daily108Readiness(null)).toBe('no-baseline');
  });
  it('ready when push-ups and squats baselines clear the bar', () => {
    expect(daily108Readiness(checkIn('2027-01-01', { pushUps: 15, squats: 25 }))).toBe('ready');
    expect(daily108Readiness(checkIn('2027-01-01', { pushUps: 40, squats: 60 }))).toBe('ready');
  });
  it('building otherwise (incl. missing performance values)', () => {
    expect(daily108Readiness(checkIn('2027-01-01', { pushUps: 5, squats: 40 }))).toBe('building');
    expect(daily108Readiness(checkIn('2027-01-01', { weightKg: 80 }))).toBe('building');
  });
});

describe('capabilityLevel', () => {
  it('no baseline assumes beginner', () => {
    expect(capabilityLevel(null)).toBe('beginner');
  });
  it('measurements-only baseline stays beginner', () => {
    expect(capabilityLevel(checkIn('2027-01-01', { weightKg: 80, waistCm: 90 }))).toBe('beginner');
  });
  it('intermediate at the ready bar (15 push-ups, 25 squats)', () => {
    expect(capabilityLevel(checkIn('2027-01-01', { pushUps: 15, squats: 25 }))).toBe('intermediate');
  });
  it('advanced at double the bar', () => {
    expect(capabilityLevel(checkIn('2027-01-01', { pushUps: 30, squats: 45 }))).toBe('advanced');
  });
  it('expert needs a 60s dead hang plus 40 push-ups', () => {
    expect(capabilityLevel(checkIn('2027-01-01', { pushUps: 40, squats: 50, deadHangSec: 60 }))).toBe('expert');
    expect(capabilityLevel(checkIn('2027-01-01', { pushUps: 40, squats: 50 }))).toBe('advanced');
  });
});

describe('effectiveLevel', () => {
  it('steps up and down one tier, clamped at both ends', () => {
    expect(effectiveLevel('beginner', 'up')).toBe('intermediate');
    expect(effectiveLevel('intermediate', 'up')).toBe('advanced');
    expect(effectiveLevel('advanced', 'up')).toBe('expert');
    expect(effectiveLevel('expert', 'up')).toBe('expert');
    expect(effectiveLevel('expert', 'down')).toBe('advanced');
    expect(effectiveLevel('beginner', 'down')).toBe('beginner');
  });
  it('hold and undefined leave the level unchanged', () => {
    expect(effectiveLevel('intermediate', 'hold')).toBe('intermediate');
    expect(effectiveLevel('intermediate', undefined)).toBe('intermediate');
  });
});

describe('fit flow order and levels (DR-37)', () => {
  const perf = FIT_METRICS.filter((m) => m.category === 'performance');
  it('resting heart rate is the first performance stage', () => {
    expect(perf[0].key).toBe('restingHr');
  });
  it('exercise metrics carry 0-based level ladders; measures do not', () => {
    for (const key of ['pushUps', 'squats', 'plankSec', 'deadHangSec', 'crunches', 'burpees', 'sitReachCm'] as const) {
      const m = FIT_METRIC_BY_KEY.get(key)!;
      expect(m.levels && m.levels.length >= 4, key).toBeTruthy();
    }
    expect(FIT_METRIC_BY_KEY.get('restingHr')!.levels).toBeUndefined();
    expect(FIT_METRIC_BY_KEY.get('mileSec')!.levels).toBeUndefined();
  });
  it('extended body comp metrics are optional scale entries', () => {
    for (const k of ['subcutaneousFatPct', 'boneMassKg', 'proteinPct', 'skeletalMusclePct'] as const) {
      const m = FIT_METRIC_BY_KEY.get(k);
      expect(m, k).toBeTruthy();
      expect(m!.category).toBe('scale');
    }
    expect(FIT_METRIC_BY_KEY.get('boneMassKg')!.unit).toBe('kg');
  });
  it('push-up ladder runs incline to one-arm', () => {
    const lv = FIT_METRIC_BY_KEY.get('pushUps')!.levels!;
    expect(lv[0]).toBe('Incline');
    expect(lv[lv.length - 1]).toBe('One-arm');
    expect(lv.indexOf('Standard')).toBe(2);
  });
});
