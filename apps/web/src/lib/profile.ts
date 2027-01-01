/** One-time onboarding profile: name, email, gender, age, height.
 * Email is the identity key: the user id is derived from it
 * (deterministic hash), so the same email on another device joins
 * the same user and a different email creates a new one. Gender
 * picks the chibi base (Lin ♀ / Shao ♂) for measurement guidance.
 * A profile created before email existed keeps its legacy local
 * user id when the email is added later in Settings. */

import { LOCAL_USER_ID } from './types';

export type Gender = 'female' | 'male';
export type ChibiBase = 'lin' | 'shao';

/** First-time wizard answers (local-only by default, like the other
 * consent-gated profile fields; they curate starter-plan suggestions). */
export type ActivityLevel = 'sedentary' | 'light' | 'active' | 'athlete';
export type Goal = 'get-moving' | 'lose-fat' | 'build-strength' | 'flexibility' | 'general';
export type DietType = 'none' | 'vegetarian' | 'vegan' | 'keto' | 'high-protein';
export type Equipment = 'bodyweight' | 'bands' | 'dumbbells' | 'full';

import { defaultUnitsForLocale, type UnitsPref } from './units';

export interface UserProfile {
  id: string;
  userId: string;
  name: string;
  email: string;
  gender: Gender;
  ageYears: number;
  heightCm: number;
  activityLevel?: ActivityLevel;
  goal?: Goal;
  dietType?: DietType;
  allergies?: string;
  /** e.g. 'knees' | 'back' | 'shoulders' | 'wrists' */
  problemAreas?: string[];
  minutesPerDay?: number;
  equipment?: Equipment;
  /** Preset picture choice (an avatarSrc path); uploads live in
   * the device-local profilePhotos store, keyed by user id. */
  picSrc?: string;
  /** Global unit preferences (weight/tape/distance display). */
  units?: UnitsPref;
  createdAt: number;
  updatedAt: number;
}

export interface ProfileInput {
  name: string;
  email: string;
  gender: Gender | '';
  ageYears: number | null;
  heightCm: number | null;
  activityLevel?: ActivityLevel;
  goal?: Goal;
  dietType?: DietType;
  allergies?: string;
  problemAreas?: string[];
  minutesPerDay?: number;
  equipment?: Equipment;
  units?: UnitsPref;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Deterministic per-email user id (FNV-1a): same email → same id
 * on every device; different email → different user. */
export function userIdForEmail(email: string): string {
  const norm = normalizeEmail(email);
  let h = 0x811c9dc5;
  for (let i = 0; i < norm.length; i++) {
    h ^= norm.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `u-${h.toString(16).padStart(8, '0')}`;
}

export function validateProfileInput(i: ProfileInput): string[] {
  const errors: string[] = [];
  if (!i.name.trim()) errors.push('Name is required');
  const email = normalizeEmail(i.email);
  if (!email) errors.push('Email is required');
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.push('Enter a valid email');
  if (i.gender !== 'female' && i.gender !== 'male') errors.push('Choose Female or Male');
  if (i.ageYears == null || !Number.isFinite(i.ageYears) || i.ageYears < 5 || i.ageYears > 100) errors.push('Age: enter 5–100');
  if (i.heightCm == null || !Number.isFinite(i.heightCm) || i.heightCm < 100 || i.heightCm > 250) errors.push('Height: enter 100–250 cm');
  return errors;
}

export function buildProfile(input: ProfileInput, userIdHint?: string, now = Date.now(), existing?: UserProfile): UserProfile {
  const userId = existing?.userId ?? userIdHint ?? userIdForEmail(input.email);
  return {
    id: userId,
    userId,
    name: input.name.trim(),
    email: normalizeEmail(input.email),
    gender: input.gender as Gender,
    // Clone: existing/input units may be $state proxies (App profile)
    // which IDB structured clone rejects (DataCloneError silently
    // dropped a gender edit in e2e, 2026-12-31).
    units: input.units ? { ...input.units } : existing?.units ? { ...existing.units } : defaultUnitsForLocale(),
    ageYears: Math.round(input.ageYears ?? 0),
    heightCm: Math.round(input.heightCm ?? 0),
    activityLevel: input.activityLevel ?? existing?.activityLevel,
    goal: input.goal ?? existing?.goal,
    dietType: input.dietType ?? existing?.dietType,
    allergies: (() => { const a = (input.allergies ?? existing?.allergies ?? '').trim(); return a || undefined; })(),
    problemAreas: input.problemAreas ? [...input.problemAreas] : existing?.problemAreas ? [...existing.problemAreas] : undefined,
    minutesPerDay: input.minutesPerDay ?? existing?.minutesPerDay,
    equipment: input.equipment ?? existing?.equipment,
    picSrc: existing?.picSrc,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now
  };
}

/** Measurement sex base: profile gender wins, avatar choice is the
 * pre-onboarding fallback. */
export function sexBaseForProfile(p: UserProfile | null, fallback: ChibiBase): ChibiBase {
  if (!p) return fallback;
  return p.gender === 'female' ? 'lin' : 'shao';
}

/** 175 cm → 5'9" (rounded to the nearest inch). */
export function heightLabel(cm: number): string {
  const totalInches = Math.round(cm / 2.54);
  const ft = Math.floor(totalInches / 12);
  const inch = totalInches - ft * 12;
  return `${ft}'${inch}"`;
}

/** localStorage key caching the logged-in identity (email-derived
 * session). Logout removes it; login sets it from the email alone
 * — the seam where real auth verification plugs in later. */
export const SESSION_KEY = 'kata-session';

/** What gets cached at login: normalized email, or the legacy
 * user id for profiles created before email existed. */
export function sessionKeyFor(p: UserProfile): string {
  return p.email ? normalizeEmail(p.email) : p.userId;
}

/** Import bridge (local → deployed): map every exported userId to
 * its canonical id in the target environment — email profiles to
 * their email-derived id (stable across devices), legacy no-email
 * profiles to the importing target user (auth uuid once hosted). */
export function buildUserIdMap(profiles: Array<{ userId: string; email?: string }>, targetUserId: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const p of profiles) {
    map.set(p.userId, p.email ? userIdForEmail(p.email) : targetUserId);
  }
  // Pre-email-era exports may carry records stamped with the local
  // sentinel and no profiles at all — adopt those into the target.
  if (!map.has(LOCAL_USER_ID)) map.set(LOCAL_USER_ID, targetUserId);
  if (!map.has(targetUserId)) map.set(targetUserId, targetUserId);
  return map;
}

export function remapRecordUserIds<T extends { userId?: string }>(records: T[], map: Map<string, string>): T[] {
  return records.map((r) => (r.userId && map.has(r.userId) ? { ...r, userId: map.get(r.userId) } : r));
}

/** Which surface the auth gate shows. Signed out means sign-in
 * ONLY: no nav chrome, no app views, on any route. The setup form
 * appears solely (a) after sign-in completed and no profile exists
 * anywhere (`onboarding`), or (b) when no email service exists at
 * all and local setup is the only way to create a first profile
 * (`local-setup`). Requesting a magic link is `link-waiting` —
 * never the form. */
export type GateState = 'loading' | 'signed-out' | 'link-waiting' | 'local-setup' | 'onboarding' | 'app';

export interface GateInput {
  loaded: boolean;
  hasProfile: boolean;
  /** Auth user confirmed signed in, but no profile found locally or remotely. */
  authConfirmedNoProfile: boolean;
  linkSent: boolean;
  linkFailed: boolean;
  supabaseEnabled: boolean;
}

export function gateStateFor(i: GateInput): GateState {
  if (!i.loaded) return 'loading';
  if (i.hasProfile) return 'app';
  if (i.authConfirmedNoProfile) return 'onboarding';
  if (i.linkSent) return 'link-waiting';
  if (i.linkFailed && !i.supabaseEnabled) return 'local-setup';
  return 'signed-out';
}

/** Resolve the active profile from a cached session key. */
export function findProfileForSession(profiles: UserProfile[], key: string | null): UserProfile | null {
  if (!key) return null;
  const norm = key.trim().toLowerCase();
  return profiles.find((p) => (p.email ? normalizeEmail(p.email) === norm : false) || p.userId === key) ?? null;
}
