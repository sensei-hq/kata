/** Pure Focus/TV-mode timer logic — unit-tested, no DOM or storage.
 * Daily 108 sessions keep using the existing session pause logic in
 * +page.svelte (pause intervals recorded exactly once); this module
 * covers the Library practice timer and small shared helpers. */

export interface PracticeTimer {
  running: boolean;
  accumulatedSec: number;
  /** Epoch ms when the current running stretch began; null when paused. */
  runningSince: number | null;
  /** Countdown target in seconds; null = count-up. */
  presetSec: number | null;
  completed: boolean;
}

export function createPracticeTimer(presetSec: number | null = null): PracticeTimer {
  return { running: false, accumulatedSec: 0, runningSince: null, presetSec, completed: false };
}

export function practiceElapsedSec(timer: PracticeTimer, now: number): number {
  const live = timer.running && timer.runningSince !== null
    ? Math.max(0, (now - timer.runningSince) / 1000)
    : 0;
  return timer.accumulatedSec + live;
}

/** Seconds left on a countdown preset; null in count-up mode. */
export function practiceRemainingSec(timer: PracticeTimer, now: number): number | null {
  if (timer.presetSec === null) return null;
  return Math.max(0, timer.presetSec - practiceElapsedSec(timer, now));
}

/** 0..1 progress. Countdown: elapsed/preset. Count-up: position within
 * the current minute, so the bar still gives a sense of rhythm. */
export function practiceProgress(timer: PracticeTimer, now: number): number {
  const elapsed = practiceElapsedSec(timer, now);
  if (timer.presetSec !== null && timer.presetSec > 0) {
    return Math.min(1, Math.max(0, elapsed / timer.presetSec));
  }
  return (elapsed % 60) / 60;
}

/** Idempotent play/pause: toggling to the current state is a no-op, so
 * echoing controls (button + Space + tap) can never double-count time. */
export function setPracticeRunning(timer: PracticeTimer, next: boolean, now: number): PracticeTimer {
  if (timer.running === next) return timer;
  if (next) {
    // Restarting a finished countdown starts it over.
    if (timer.completed) {
      return { ...timer, running: true, accumulatedSec: 0, runningSince: now, completed: false };
    }
    return { ...timer, running: true, runningSince: now };
  }
  return {
    ...timer,
    running: false,
    accumulatedSec: practiceElapsedSec(timer, now),
    runningSince: null
  };
}

export function togglePractice(timer: PracticeTimer, now: number): PracticeTimer {
  return setPracticeRunning(timer, !timer.running, now);
}

/** Pick a countdown preset (or null for count-up); resets to zero. */
export function setPracticePreset(
  timer: PracticeTimer,
  presetSec: number | null,
  now: number,
  autoStart = true
): PracticeTimer {
  return {
    running: autoStart,
    accumulatedSec: 0,
    runningSince: autoStart ? now : null,
    presetSec,
    completed: false
  };
}

export function resetPractice(timer: PracticeTimer): PracticeTimer {
  return { ...timer, running: false, accumulatedSec: 0, runningSince: null, completed: false };
}

/** If a running countdown has reached its preset, freeze it at the
 * preset and report justCompleted exactly once (for flash/beep). */
export function completePracticeIfDue(
  timer: PracticeTimer,
  now: number
): { timer: PracticeTimer; justCompleted: boolean } {
  if (
    timer.presetSec === null ||
    timer.completed ||
    !timer.running ||
    practiceElapsedSec(timer, now) < timer.presetSec
  ) {
    return { timer, justCompleted: false };
  }
  return {
    timer: {
      ...timer,
      running: false,
      accumulatedSec: timer.presetSec,
      runningSince: null,
      completed: true
    },
    justCompleted: true
  };
}

/** Wrap-around index for prev/next queues; -1 when the queue is empty. */
export function wrapIndex(index: number, delta: number, length: number): number {
  if (length <= 0) return -1;
  return (((index + delta) % length) + length) % length;
}

/** Rep counters never go below zero (or above an optional cap). */
export function clampCount(value: number, delta: number, max = Number.POSITIVE_INFINITY): number {
  return Math.min(max, Math.max(0, Math.floor(value) + Math.floor(delta)));
}

/** 0..1 fraction for progress bars/rings; safe for zero targets. */
export function progressFraction(done: number, target: number): number {
  if (!Number.isFinite(done) || !Number.isFinite(target) || target <= 0) return 0;
  return Math.min(1, Math.max(0, done / target));
}
