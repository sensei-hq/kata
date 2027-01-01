/** My Chibi — avatar progression (stage 1 chubby → stage 5 fit).
 * Pure logic only: stage names, weight→stage interpolation, share stats.
 * The user's photo (if any) lives in IndexedDB on-device only and is
 * never exported or uploaded; AI chibi conversion is a future service,
 * so for now the user picks the closest stage manually. */
import { shiftDateKey } from './dates';
import { activeUserId, type AvatarSettings } from './types';

export type ChibiBase = 'lin' | 'shao';
export type AvatarBase = ChibiBase | 'photo';

export interface AvatarStageInfo {
  stage: number; // 1..5
  name: string;
  /** Kind, funny, never shaming — abs or the current lack thereof. */
  blurb: string;
}

export const AVATAR_STAGES: AvatarStageInfo[] = [
  { stage: 1, name: 'Starting out', blurb: 'Every warrior begins somewhere. The abs are in there — currently in stealth mode.' },
  { stage: 2, name: 'Finding rhythm', blurb: 'Showing up is working. The stealth abs are sending faint signals.' },
  { stage: 3, name: 'Building strength', blurb: 'Noticeably stronger. Abs have RSVP’d “maybe”.' },
  { stage: 4, name: 'Lean & athletic', blurb: 'Lean, quick, capable. Abs attend most days now.' },
  { stage: 5, name: 'Warrior form', blurb: 'Full warrior form. Abs present, accounted for, and showing off a little.' }
];

export function clampStage(stage: number): number {
  if (!Number.isFinite(stage)) return 1;
  return Math.min(5, Math.max(1, Math.round(stage)));
}

export function stageInfo(stage: number): AvatarStageInfo {
  return AVATAR_STAGES[clampStage(stage) - 1];
}

import { assetUrl } from './assets';

export function avatarSrc(base: ChibiBase, stage: number): string {
  return assetUrl(`avatar-${base}-${clampStage(stage)}.webp`);
}

/** Fraction of the way from start weight to goal weight, 0..1.
 * Works for losing or gaining; overshoot clamps. Null when the inputs
 * can't define a journey (missing, non-positive, or start === goal). */
export function stageProgress(
  startKg: number | undefined,
  currentKg: number | undefined,
  goalKg: number | undefined
): number | null {
  if (!startKg || !currentKg || !goalKg) return null;
  if (startKg <= 0 || currentKg <= 0 || goalKg <= 0) return null;
  if (startKg === goalKg) return null;
  const p = (startKg - currentKg) / (startKg - goalKg);
  return Math.min(1, Math.max(0, p));
}

/** Suggested stage from weight: stage 1 at start, stage 5 at goal,
 * evenly interpolated (nearest stage). Null without a full journey. */
export function suggestStage(
  startKg: number | undefined,
  currentKg: number | undefined,
  goalKg: number | undefined
): number | null {
  const p = stageProgress(startKg, currentKg, goalKg);
  if (p === null) return null;
  return clampStage(1 + Math.round(p * 4));
}

export function defaultAvatarSettings(now = Date.now()): AvatarSettings {
  return {
    id: 'avatar',
    userId: activeUserId(),
    createdAt: now,
    updatedAt: now,
    base: 'shao',
    chibiBase: 'shao',
    stage: 1,
    manualOverride: false,
    autoApply: false
  };
}

/** Distinct days with at least one session. */
export function activeDayCount(days: Iterable<string>): number {
  return new Set(days).size;
}

/** Consecutive active days ending today (or yesterday, so an unfinished
 * today doesn't break the streak before the workout happens). */
export function currentStreak(days: Iterable<string>, todayKey: string): number {
  const set = new Set(days);
  let cursor = set.has(todayKey) ? todayKey : shiftDateKey(todayKey, -1);
  if (!set.has(cursor)) return 0;
  let streak = 0;
  while (set.has(cursor)) {
    streak += 1;
    cursor = shiftDateKey(cursor, -1);
  }
  return streak;
}
