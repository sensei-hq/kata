import { describe, expect, it } from 'vitest';
import {
  animSecFor, nextGapSec, repPosition, suryaPosition,
  MAX_GAP_SEC, MIN_GAP_SEC
} from './cadence';

const planned = { animSec: 2, gapSec: 1, repsPerSet: 3, restSec: 10 };

describe('rep cadence', () => {
  it('counts a rep when its animation loop completes, then gaps', () => {
    expect(repPosition(0, planned)).toMatchObject({ reps: 0, phase: 'anim', secLeft: 2, setIndex: 0, repInSet: 0 });
    expect(repPosition(2, planned)).toMatchObject({ reps: 1, phase: 'gap', secLeft: 1 });
    expect(repPosition(3, planned)).toMatchObject({ reps: 1, phase: 'anim', repInSet: 1 });
    expect(repPosition(8.9, planned)).toMatchObject({ reps: 3, phase: 'gap' });
  });

  it('rests after each set, then starts the next set', () => {
    expect(repPosition(9, planned)).toMatchObject({ reps: 3, phase: 'rest', secLeft: 10, setIndex: 0 });
    expect(repPosition(19, planned)).toMatchObject({ reps: 3, phase: 'anim', setIndex: 1, repInSet: 0 });
  });

  it('open mode has no set rests', () => {
    const open = { animSec: 2, gapSec: 1, repsPerSet: Infinity, restSec: 10 };
    const p = repPosition(7.5, open);
    expect(p.reps).toBe(2);
    expect(p.phase).toBe('anim');
    expect(p.setIndex).toBe(0);
  });
});

describe('surya cadence', () => {
  it('advances stages with a gap between each, counts full cycles', () => {
    expect(suryaPosition(0, 4, 2)).toMatchObject({ cycles: 0, stageIdx: 0, phase: 'stage', secLeft: 4 });
    expect(suryaPosition(4, 4, 2)).toMatchObject({ stageIdx: 0, phase: 'gap', secLeft: 2 });
    expect(suryaPosition(6, 4, 2)).toMatchObject({ stageIdx: 1, phase: 'stage' });
    expect(suryaPosition(72, 4, 2)).toMatchObject({ cycles: 1, stageIdx: 0, phase: 'stage' });
  });
});

describe('gap learning', () => {
  it('slower than counted widens the gap; faster narrows it', () => {
    expect(nextGapSec(1, 18, 12)).toBe(1.5); // counted 18, did 12 -> slower
    expect(nextGapSec(1, 10, 15)).toBe(0.67); // counted 10, did 15 -> faster
  });

  it('clamps and ignores zero counts', () => {
    expect(nextGapSec(MAX_GAP_SEC, 100, 1)).toBe(MAX_GAP_SEC);
    expect(nextGapSec(MIN_GAP_SEC, 1, 100)).toBe(MIN_GAP_SEC);
    expect(nextGapSec(2, 0, 10)).toBe(2);
    expect(nextGapSec(2, 10, 0)).toBe(2);
  });

  it('has per-exercise animation durations with a sane fallback', () => {
    expect(animSecFor('push-ups')).toBeGreaterThan(0);
    expect(animSecFor('unknown-exercise')).toBe(2);
  });
});
