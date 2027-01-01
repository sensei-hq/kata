/** Seed calendars.
 * Les Mills Combat Ultimate Warrior Hybrid transcribed from the PDF
 * (source of truth — the supplied JSONs disagreed with it in weeks 6–9).
 * Week 1 starts Mon 2027-01-04 so rest falls on Sunday; Fri/Sat before are
 * filler (COMBAT 30 / COMBAT 45), Sun 2027-01-03 rest.
 */
import { addDays, dateKey } from './dates';
import { SURYA_STAGES } from './surya';

export interface Track {
  id: string;
  title: string;
  videoFile: string;
  /** Where the workout content ends (trainer-advice tail after this is
   * skippable). Unset by default; learned per workout at runtime and
   * stored in TrackSettings — do not invent timestamps here. */
  contentEndSec?: number;
}

export interface ScheduleDay {
  date: string; // YYYY-MM-DD
  label: string;
  week: number | null; // null for filler days
  dayInWeek: number | null; // 1..7
  isFiller: boolean;
  isRest: boolean;
  tracks: Track[];
}

/** Track title -> local video filename in ~/Fitness/Les Mills Combat.
 * Reference only in this slice; katad serves the files in phase 2. */
export const VIDEO_FILES: Record<string, string> = {
  'COMBAT 30': '03 Combat 30 - Kick Start.mp4',
  'COMBAT 45': '04 Combat 45 - Power Kata.mp4',
  'COMBAT 60 LIVE': "05 Combat 60 Live ~ Ultimate Warrior's Workout.mp4",
  'COMBAT 60': '06 Combat 60 ~ Extreme Cardio Fighter.mp4',
  'HIIT: Power': '07 HIIT 1 ~ Power.mp4',
  'HIIT: Plyo': '08 HIIT 2 ~ Shock Plyo.mp4',
  'Warrior 1: Upper Body': '09 Warrior 1 ~ Upper Body Blow Out.mp4',
  'Warrior 2: Lower Body': '10 Warrior 2 ~ Lower Body Lean Out.mp4',
  'Core Attack': '11 Core Attack.mp4',
  'Inner Warrior': '12 Inner Warrior ~ Stretch & Strength.mp4'
};

/** Display title for a video track: the track title plus the
 * filename's descriptor suffix ('03 Combat 30 - Kick Start.mp4'
 * → 'COMBAT 30 · Kick Start'). The filename itself is never shown. */
/** Workout length in minutes, read from the title number
 * ('COMBAT 30' → 30). Undefined for untitled-length tracks. */
export function trackDurationMinutes(track: Track): number | undefined {
  const m = /(\d+)/.exec(track.title);
  return m ? Number(m[1]) : undefined;
}

export function trackDurationLabel(track: Track): string | undefined {
  const mins = trackDurationMinutes(track);
  return mins === undefined ? undefined : `${mins} minutes`;
}

export function trackDisplayTitle(track: Track): string {
  const desc = (track.videoFile ?? '').replace(/\.mp4$/i, '').replace(/^\d+\s*/, '').trim();
  const dash = desc.indexOf(' - ');
  const suffix = dash >= 0 ? desc.slice(dash + 3).trim() : '';
  return suffix ? `${track.title} · ${suffix}` : track.title;
}

/** Split a calendar entry on " & " into separately trackable tracks. */
export function splitTracks(entry: string): string[] {
  if (entry === 'Rest') return [];
  return entry.split(' & ').map((t) => t.trim());
}

function slug(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function makeTracks(date: string, entry: string): Track[] {
  return splitTracks(entry).map((title, i) => ({
    id: `${date}:${i}:${slug(title)}`,
    title,
    videoFile: VIDEO_FILES[title] ?? ''
  }));
}

/** Weeks 1–8 full (Mon..Sun), week 9 Mon–Thu. 60 program days total. */
export const LES_MILLS_WEEKS: string[][] = [
  ['COMBAT 30', 'HIIT: Power & Inner Warrior', 'COMBAT 30 & Core Attack', 'HIIT: Plyo & Inner Warrior', 'COMBAT 45', 'Warrior 2: Lower Body', 'Rest'],
  ['COMBAT 60', 'HIIT: Power & Inner Warrior', 'COMBAT 30 & Core Attack', 'HIIT: Power & Inner Warrior', 'COMBAT 45', 'Warrior 1: Upper Body', 'Rest'],
  ['COMBAT 60', 'HIIT: Power & Inner Warrior', 'COMBAT 60', 'HIIT: Power & Inner Warrior', 'COMBAT 30 & Core Attack', 'COMBAT 45', 'Rest'],
  ['COMBAT 60', 'Warrior 1: Upper Body & Core Attack', 'COMBAT 45', 'Warrior 2: Lower Body & Inner Warrior', 'COMBAT 60', 'Warrior 1: Upper Body & Core Attack', 'Rest'],
  ['COMBAT 60 LIVE', 'Warrior 2: Lower Body & Inner Warrior', 'COMBAT 45', 'Warrior 1: Upper Body & Core Attack', 'COMBAT 60 LIVE', 'Warrior 2: Lower Body & Inner Warrior', 'Rest'],
  ['COMBAT 45', 'Warrior 1: Upper Body & Core Attack', 'COMBAT 60 LIVE', 'Warrior 2: Lower Body & Inner Warrior', 'COMBAT 45 & Core Attack', 'COMBAT 60', 'Rest'],
  ['COMBAT 60 LIVE', 'HIIT: Power & Inner Warrior', 'COMBAT 45', 'HIIT: Plyo & Core Attack', 'COMBAT 60 LIVE', 'HIIT: Power & Inner Warrior', 'Rest'],
  ['COMBAT 45', 'HIIT: Plyo & Core Attack', 'COMBAT 60 LIVE', 'HIIT: Power & Inner Warrior', 'COMBAT 45', 'HIIT: Plyo & Core Attack', 'Rest'],
  ['COMBAT 60 LIVE', 'HIIT: Power & Inner Warrior', 'COMBAT 45', 'HIIT: Plyo & Core Attack']
];

export const FILLER: { date: string; entry: string }[] = [
  { date: '2027-01-01', entry: 'COMBAT 30' },
  { date: '2027-01-02', entry: 'COMBAT 45' },
  { date: '2027-01-03', entry: 'Rest' }
];

export const PROGRAM_START = '2027-01-04'; // Monday, Week 1 Day 1

export interface ProgramExerciseTag {
  name: string;
  focus: string[];
  /** Daily 108 exercise this maps to, when it has one. */
  exerciseId?: string;
  variant?: string;
}

/** Exercise inventory inside the Les Mills Combat videos (program-level,
 * from the curated set Jerry named: bear crawl, squats, curls, crunches).
 * Per-track exercise timestamps are the catalog-import slice. */
export const LESMILLS_EXERCISES: ProgramExerciseTag[] = [
  { name: 'Bear crawl', focus: ['upper', 'core'] },
  { name: 'Squats', focus: ['lower'], exerciseId: 'squats', variant: 'Bodyweight' },
  { name: 'Lunges', focus: ['lower'], exerciseId: 'lunges', variant: 'Bodyweight · per leg' },
  { name: 'Push-ups', focus: ['upper'], exerciseId: 'push-ups', variant: 'Standard' },
  { name: 'Bicep curls', focus: ['upper'] },
  { name: 'Crunches', focus: ['core'], exerciseId: 'abs', variant: 'Crunches' },
  { name: 'Bicycle crunches', focus: ['core'] },
  { name: 'Knee strikes', focus: ['core', 'lower'], exerciseId: 'abs', variant: 'Knee strikes (hiza-geri)' },
  { name: 'Front kicks', focus: ['lower', 'cardio'] },
  { name: 'Side kicks', focus: ['lower', 'cardio'] },
  { name: 'Torso twists', focus: ['core'] },
  { name: 'Jumping jacks', focus: ['cardio'] }
];

/** Synthetic track for a YouTube program: title = program name, so a
 * scanned local download links by catalogKey and plays inline through
 * the same movie-session machinery as catalog tracks. */
export function youtubeTrackFor(slug: string, title: string, videoFile = ''): Track {
  return { id: `yt-${slug}`, title, videoFile };
}

export function buildLesMillsSchedule(): ScheduleDay[] {
  const days: ScheduleDay[] = FILLER.map((f) => ({
    date: f.date,
    label: f.entry === 'Rest' ? 'Rest (filler)' : `${f.entry} (filler)`,
    week: null,
    dayInWeek: null,
    isFiller: true,
    isRest: f.entry === 'Rest',
    tracks: makeTracks(f.date, f.entry)
  }));

  let cursor = parseDateKey(PROGRAM_START);
  LES_MILLS_WEEKS.forEach((week, wi) => {
    week.forEach((entry, di) => {
      const date = dateKey(cursor);
      days.push({
        date,
        label: entry,
        week: wi + 1,
        dayInWeek: di + 1,
        isFiller: false,
        isRest: entry === 'Rest',
        tracks: makeTracks(date, entry)
      });
      cursor = addDays(cursor, 1);
    });
  });
  return days;
}

export function parseDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** One stage of a multi-stage exercise (generic shape — mirrors
 * metadata.exercises.stages jsonb, DR-28). `anim` is a public chibi
 * asset path resolved via assetUrl(); personal media never lives here. */
export interface StageDef {
  name: string;
  sanskrit?: string;
  cue?: string;
  breath?: string;
  anim?: string;
  leadLeg?: boolean;
}

export interface ExerciseDef {
  id: string;
  name: string;
  variants: string[];
  defaultVariant: string;
  defaultMode: 'planned' | 'open';
  basisSets: number;
  basisReps: number;
  target: number;
  /** Public chibi loop asset path (resolved via assetUrl). */
  anim?: string;
  /** Present for multi-stage exercises (e.g. Surya's 12 stages). */
  stages?: StageDef[];
}

export const DAILY_108: ExerciseDef[] = [
  { id: 'surya-namaskar', name: 'Surya Namaskar', variants: ['Full sequence', 'Half / modified'], defaultVariant: 'Full sequence', defaultMode: 'planned', basisSets: 2, basisReps: 12, target: 108, anim: 'anim-surya.webp', stages: SURYA_STAGES.map((s) => ({ name: s.english, sanskrit: s.sanskrit, cue: s.cue, breath: s.breath, anim: `anim-surya-${s.n}.webp`, ...(s.leadLeg ? { leadLeg: true } : {}) })) },
  { id: 'push-ups', name: 'Push-ups', variants: ['Incline', 'Knee', 'Standard', 'Diamond', 'Wide', 'Narrow', 'Decline', 'Pike', 'Archer', 'Weighted', 'Up-and-down plank', 'Push-up row', 'Single-leg', 'Rotational (T)', 'Climber', 'Handstand (wall)', 'One-arm'], defaultVariant: 'Standard', defaultMode: 'planned', basisSets: 3, basisReps: 12, target: 108, anim: 'anim-pushup.webp' },
  { id: 'squats', name: 'Squats', variants: ['Bodyweight', 'Goblet', 'Barbell'], defaultVariant: 'Bodyweight', defaultMode: 'open', basisSets: 3, basisReps: 18, target: 108, anim: 'anim-squat.webp' },
  { id: 'lunges', name: 'Lunges', variants: ['Bodyweight · per leg', 'Dumbbell', 'Walking'], defaultVariant: 'Bodyweight · per leg', defaultMode: 'planned', basisSets: 3, basisReps: 12, target: 108, anim: 'anim-lunge.webp' },
  { id: 'pull-ups', name: 'Pull-ups', variants: ['Dead hang', 'Scapular pull', 'Assisted · band', 'Assisted · machine', 'Chin-up', 'Neutral grip', 'Strict', 'Negative', 'Weighted', 'Muscle-up', 'Single-arm hang', 'One-arm'], defaultVariant: 'Assisted · band', defaultMode: 'open', basisSets: 2, basisReps: 6, target: 108, anim: 'anim-pullup.webp' },
  { id: 'abs', name: 'Abs', variants: ['Knee strikes (hiza-geri)', 'Side leg raises (yoko-geri prep)', 'V-ups', 'Flutter kicks', 'Horse stance (kiba-dachi)', 'Crunches', 'Hanging leg raises', 'Standing leg raises'], defaultVariant: 'Crunches', defaultMode: 'planned', basisSets: 3, basisReps: 12, target: 108, anim: 'anim-abs.webp' }
];

export const DAILY_TARGET_TOTAL = DAILY_108.reduce((a, e) => a + e.target, 0); // 648
