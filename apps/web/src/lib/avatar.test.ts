import { describe, expect, it } from 'vitest';
import {
  AVATAR_STAGES, activeDayCount, avatarSrc, clampStage, currentStreak,
  stageInfo, stageProgress, suggestStage
} from './avatar';

describe('avatar stages', () => {
  it('has five named stages, 1..5', () => {
    expect(AVATAR_STAGES.map((s) => s.stage)).toEqual([1, 2, 3, 4, 5]);
    expect(stageInfo(1).name).toBe('Starting out');
    expect(stageInfo(5).name).toBe('Warrior form');
  });

  it('clamps stage and builds asset paths', () => {
    expect(clampStage(0)).toBe(1);
    expect(clampStage(9)).toBe(5);
    expect(clampStage(2.6)).toBe(3);
    expect(clampStage(Number.NaN)).toBe(1);
    expect(avatarSrc('lin', 3)).toBe('/chibi/avatar-lin-3.webp');
    expect(avatarSrc('shao', 99)).toBe('/chibi/avatar-shao-5.webp');
  });
});

describe('weight → stage interpolation', () => {
  it('stage 1 at start, stage 5 at goal, even steps between (losing)', () => {
    // 100kg → 80kg goal: each 5kg is one stage.
    expect(suggestStage(100, 100, 80)).toBe(1);
    expect(suggestStage(100, 95, 80)).toBe(2);
    expect(suggestStage(100, 90, 80)).toBe(3);
    expect(suggestStage(100, 85, 80)).toBe(4);
    expect(suggestStage(100, 80, 80)).toBe(5);
  });

  it('rounds to the nearest stage', () => {
    expect(suggestStage(100, 98, 80)).toBe(1); // 10% of the way
    expect(suggestStage(100, 97, 80)).toBe(2); // 15% crosses the 12.5% line
    expect(suggestStage(100, 82, 80)).toBe(5); // 90% rounds to warrior
  });

  it('works for gaining toward a goal too', () => {
    expect(suggestStage(60, 60, 75)).toBe(1);
    expect(suggestStage(60, 67.5, 75)).toBe(3);
    expect(suggestStage(60, 75, 75)).toBe(5);
  });

  it('clamps before the start and past the goal', () => {
    expect(suggestStage(100, 105, 80)).toBe(1);
    expect(suggestStage(100, 70, 80)).toBe(5);
    expect(stageProgress(100, 105, 80)).toBe(0);
    expect(stageProgress(100, 70, 80)).toBe(1);
    expect(stageProgress(100, 90, 80)).toBe(0.5);
  });

  it('returns null without a definable journey', () => {
    expect(suggestStage(undefined, 90, 80)).toBeNull();
    expect(suggestStage(100, undefined, 80)).toBeNull();
    expect(suggestStage(100, 90, undefined)).toBeNull();
    expect(suggestStage(90, 90, 90)).toBeNull(); // start === goal
    expect(suggestStage(0, 90, 80)).toBeNull();
    expect(suggestStage(100, -1, 80)).toBeNull();
  });
});

describe('share-card stats', () => {
  it('counts distinct active days', () => {
    expect(activeDayCount(['2027-01-01', '2027-01-01', '2027-01-02'])).toBe(2);
    expect(activeDayCount([])).toBe(0);
  });

  it('streak ends today, or yesterday if today is not done yet', () => {
    const days = ['2027-01-01', '2027-01-02', '2027-01-03'];
    expect(currentStreak(days, '2027-01-03')).toBe(3);
    expect(currentStreak(days, '2027-01-04')).toBe(3); // today pending
    expect(currentStreak(days, '2027-01-05')).toBe(0); // gap breaks it
    expect(currentStreak([], '2027-01-03')).toBe(0);
  });
});
