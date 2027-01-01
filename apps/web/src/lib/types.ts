/** Kata Route A — core record types.
 * Every persisted record carries id/userId/createdAt/updatedAt so the JSON
 * export can become the import format for katad/SQLite in phase 2.
 * userId is the local sentinel until accounts exist (PRD OQ-19).
 */
import type { Plan, Program } from './plan';
import type { FitCheckIn, FitSettings } from './fittest';
import type { DietLog, DietSettings, MealTemplate } from './diet';
import type { UserProfile } from './profile';

export const LOCAL_USER_ID = 'local-jerry';
/** Active identity for stamping new records: the onboarding
 * profile's user id once loaded (derived from its email), else the
 * legacy local sentinel. Set at app load / profile save. */
let activeUserIdValue = LOCAL_USER_ID;
export function activeUserId(): string {
  return activeUserIdValue;
}
export function setActiveUserId(id: string): void {
  activeUserIdValue = id || LOCAL_USER_ID;
}

export type SessionKind = 'lesmills' | 'daily108' | 'activity';
export type TrackingMode = 'planned' | 'open';
export type SessionStatus = 'completed' | 'partial';

export interface PauseInterval {
  startTs: number;
  endTs: number | null;
}

export interface SessionRecord {
  id: string;
  userId: string;
  createdAt: number;
  updatedAt: number;
  kind: SessionKind;
  /** Local calendar day the session belongs to, YYYY-MM-DD. */
  day: string;
  /** Epoch ms. Join key for later Apple Health timestamp matching. */
  startTs: number;
  endTs: number;
  pauses: PauseInterval[];
  timezone: string;
  /** Active (non-paused) seconds. */
  elapsedSec: number;
  title: string;
  /** completed | partial. Absent on pre-status records = completed. */
  status?: SessionStatus;
  notes?: string;
  // Les Mills
  trackId?: string;
  videoFile?: string;
  videoPositionSec?: number;
  videoDurationSec?: number;
  completionPct?: number;
  // Daily 108
  exerciseId?: string;
  mode?: TrackingMode;
  /** Variant snapshot at log time — history stays true when variant changes. */
  variant?: string;
  plannedSets?: number;
  plannedReps?: number;
  /** Bout target (reps) for open/bout sessions: one Start→Stop = one set. */
  targetReps?: number;
  actualSets?: number;
  actualReps?: number;
}

/** Manual (watch-logged) activity entry — badminton, walks, anything
 * not in the plan. Stored as a SessionRecord with kind 'activity',
 * title = name, variant = intensity. Auto-import from health
 * sources will produce the same shape later. */
export interface ManualActivityInput {
  title: string;
  day: string;
  startTime: string;
  endTime: string | null;
  durationMin: number | null;
  intensity: string;
  notes: string;
}

/** Per-exercise remembered state: variant, mode and basis carry to next day. */
export interface ExerciseState {
  id: string; // exerciseId
  userId: string;
  createdAt: number;
  updatedAt: number;
  variant: string;
  mode: TrackingMode;
  basisSets: number;
  basisReps: number;
  /** Learned pause between animation loops, seconds (cadence.ts).
   * Absent on older records — reads fall back to the default. */
  paceGapSec?: number;
}

/** Learned per-workout settings. contentEndSec is where the actual workout
 * ends and trainer-advice/credits tail begins; learned when the user marks
 * a session complete before the generic 95% threshold. Keyed by videoFile
 * so the same workout across calendar days shares it. */
export interface TrackSettings {
  id: string; // videoFile (or title when no file)
  userId: string;
  createdAt: number;
  updatedAt: number;
  title: string;
  videoFile?: string;
  contentEndSec?: number;
}

export interface WeightRecord {
  id: string;
  userId: string;
  createdAt: number;
  updatedAt: number;
  day: string; // YYYY-MM-DD
  kg: number;
}

/** My Chibi avatar progression settings (single record, id 'avatar').
 * base 'photo' means the user added a selfie as a private reference;
 * chibiBase is which Lin/Shao stage art represents them until AI chibi
 * conversion exists. The photo blob itself is stored separately
 * (avatarPhoto store) and is NEVER exported or uploaded. */
export interface AvatarSettings {
  id: string; // 'avatar'
  userId: string;
  createdAt: number;
  updatedAt: number;
  base: 'lin' | 'shao' | 'photo';
  chibiBase: 'lin' | 'shao';
  /** 1 (starting out) .. 5 (warrior form). */
  stage: number;
  /** True once the user moves the slider — auto-suggest stops applying
   * until they tap "Use suggested stage". Manual override always wins. */
  manualOverride: boolean;
  /** Apply the weight-based suggested stage automatically on weight entry. */
  autoApply: boolean;
  startWeightKg?: number;
  goalWeightKg?: number;
}

/** A dated My Chibi snapshot for the progression timeline. */
export interface AvatarSnapshot {
  id: string;
  userId: string;
  createdAt: number;
  updatedAt: number;
  day: string; // YYYY-MM-DD
  /** Chibi art used (photo base snapshots record the chibi stand-in). */
  base: 'lin' | 'shao';
  stage: number;
  weightKg?: number;
  note?: string;
}

export interface KataExport {
  app: 'kata';
  exportVersion: 1;
  exportedAt: string;
  userId: string;
  sessions: SessionRecord[];
  exerciseState: ExerciseState[];
  weights: WeightRecord[];
  trackSettings?: TrackSettings[];
  /** Avatar settings + snapshot metadata. The selfie photo blob is
   * deliberately excluded — it never leaves the device. */
  avatarSettings?: AvatarSettings[];
  avatarSnapshots?: AvatarSnapshot[];
  /** Program catalog + the one active plan (mix & match). Absent in
   * older exports — defaults are seeded on import. */
  programs?: Program[];
  plans?: Plan[];
  /** Weekly Fit Test check-ins + settings. Absent in older exports. */
  fitCheckIns?: FitCheckIn[];
  fitSettings?: FitSettings[];
  /** Diet planner: settings, meal templates, adherence logs.
   * Meal photos are device-local and deliberately excluded. */
  dietSettings?: DietSettings[];
  mealTemplates?: MealTemplate[];
  dietLogs?: DietLog[];
  /** One-time onboarding profile. Absent in older exports. */
  profiles?: UserProfile[];
}

export function newId(): string {
  return crypto.randomUUID();
}
