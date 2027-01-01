import { describe, expect, it } from 'vitest';
import {
  clampCount,
  completePracticeIfDue,
  createPracticeTimer,
  practiceElapsedSec,
  practiceProgress,
  practiceRemainingSec,
  progressFraction,
  resetPractice,
  setPracticePreset,
  setPracticeRunning,
  togglePractice,
  wrapIndex
} from './focus';

describe('practice timer', () => {
  it('counts up only while running; pause freezes elapsed', () => {
    let t = createPracticeTimer();
    expect(practiceElapsedSec(t, 10_000)).toBe(0);
    t = setPracticeRunning(t, true, 1_000);
    expect(practiceElapsedSec(t, 6_000)).toBe(5);
    t = setPracticeRunning(t, false, 6_000);
    expect(practiceElapsedSec(t, 60_000)).toBe(5);
    t = togglePractice(t, 60_000);
    expect(practiceElapsedSec(t, 63_500)).toBe(8.5);
  });

  it('play/pause is idempotent (echoing controls never double-count)', () => {
    let t = setPracticeRunning(createPracticeTimer(), true, 0);
    t = setPracticeRunning(t, true, 5_000);
    expect(practiceElapsedSec(t, 10_000)).toBe(10);
    t = setPracticeRunning(t, false, 10_000);
    t = setPracticeRunning(t, false, 20_000);
    expect(practiceElapsedSec(t, 30_000)).toBe(10);
  });

  it('countdown preset: remaining, progress, completion exactly once', () => {
    let t = setPracticePreset(createPracticeTimer(), 30, 0);
    expect(practiceRemainingSec(t, 0)).toBe(30);
    expect(practiceRemainingSec(t, 10_000)).toBe(20);
    expect(practiceProgress(t, 15_000)).toBe(0.5);

    const early = completePracticeIfDue(t, 29_000);
    expect(early.justCompleted).toBe(false);

    const due = completePracticeIfDue(t, 31_000);
    expect(due.justCompleted).toBe(true);
    expect(due.timer.running).toBe(false);
    expect(due.timer.completed).toBe(true);
    expect(practiceElapsedSec(due.timer, 99_000)).toBe(30);
    expect(practiceRemainingSec(due.timer, 99_000)).toBe(0);

    const again = completePracticeIfDue(due.timer, 100_000);
    expect(again.justCompleted).toBe(false);

    // Play after completion restarts the countdown.
    t = setPracticeRunning(due.timer, true, 100_000);
    expect(t.completed).toBe(false);
    expect(practiceElapsedSec(t, 105_000)).toBe(5);
  });

  it('paused countdown does not complete while paused', () => {
    let t = setPracticePreset(createPracticeTimer(), 30, 0);
    t = setPracticeRunning(t, false, 10_000);
    const res = completePracticeIfDue(t, 999_000);
    expect(res.justCompleted).toBe(false);
    expect(practiceRemainingSec(res.timer, 999_000)).toBe(20);
  });

  it('preset switch and reset zero the timer; count-up has no remaining', () => {
    let t = setPracticePreset(createPracticeTimer(), 60, 0);
    t = setPracticePreset(t, null, 5_000);
    expect(t.presetSec).toBeNull();
    expect(practiceRemainingSec(t, 65_000)).toBeNull();
    expect(practiceElapsedSec(t, 65_000)).toBe(60);
    t = resetPractice(t);
    expect(t.running).toBe(false);
    expect(practiceElapsedSec(t, 999_000)).toBe(0);
  });
});

describe('focus helpers', () => {
  it('wrapIndex cycles both directions and handles empty queues', () => {
    expect(wrapIndex(0, 1, 6)).toBe(1);
    expect(wrapIndex(5, 1, 6)).toBe(0);
    expect(wrapIndex(0, -1, 6)).toBe(5);
    expect(wrapIndex(2, -5, 6)).toBe(3);
    expect(wrapIndex(0, 1, 0)).toBe(-1);
  });

  it('clampCount floors at zero and respects a cap', () => {
    expect(clampCount(0, -1)).toBe(0);
    expect(clampCount(5, 1)).toBe(6);
    expect(clampCount(5, -2)).toBe(3);
    expect(clampCount(10, 5, 12)).toBe(12);
  });

  it('progressFraction clamps and tolerates zero targets', () => {
    expect(progressFraction(54, 108)).toBe(0.5);
    expect(progressFraction(200, 108)).toBe(1);
    expect(progressFraction(-5, 108)).toBe(0);
    expect(progressFraction(5, 0)).toBe(0);
  });
});
