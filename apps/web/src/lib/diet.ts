/** Diet planner — OMAD-first (one meal a day), simple rotation of
 * 3–4 meal templates with variations. Pure logic: eating-window /
 * fasting math (including windows that cross midnight), weekly
 * rotation, protein target, grocery staples, adherence.
 * Guidance copy is general information, not medical advice.
 */
import { shiftDateKey } from './dates';
import { parseDateKey } from './seed';

export interface MealTemplate {
  id: string;
  userId: string;
  createdAt: number;
  updatedAt: number;
  /** Short code shown in the rotation, e.g. "A". */
  code: string;
  name: string;
  emoji: string;
  description: string;
  /** Plate composition guidance, e.g. "½ veg · ¼ protein · ¼ rice/roti". */
  plate: string;
  /** Protein target in grams; 0 = use the settings-derived target. */
  proteinG: number;
  variations: string[];
  /** Staples that feed the generated shopping list. */
  staples: string[];
  sortOrder: number;
  /** Feast/flex template: logging this meal records flex automatically. */
  flex?: boolean;
}

export interface DietSettings {
  id: string; // 'diet'
  userId: string;
  createdAt: number;
  updatedAt: number;
  /** Eating window start, local "HH:MM" (24h). */
  windowStart: string;
  /** Eating window length in hours (OMAD default 1–2). */
  windowHours: number;
  /** Mon..Sun template ids (length 7). */
  rotation: string[];
  /** Optional bodyweight for the protein target derivation. */
  bodyweightKg?: number;
  /** g protein per kg bodyweight (default 1.6). */
  proteinPerKg: number;
  /** Explicit protein target override in grams; 0/unset = derived. */
  proteinTargetG?: number;
  /** User-edited extra staples always on the shopping list. */
  extraStaples: string[];
}

export type DietAdherence = 'kept' | 'window' | 'flex' | 'off-plan';

export interface DietLog {
  id: string;
  userId: string;
  createdAt: number;
  updatedAt: number;
  day: string; // YYYY-MM-DD
  templateId?: string;
  adherence: DietAdherence;
  note?: string;
  /** True when a meal photo is stored device-locally (never exported). */
  hasPhoto?: boolean;
}

export function seedMealTemplates(userId: string, now = Date.now()): MealTemplate[] {
  const base = { userId, createdAt: now, updatedAt: now, proteinG: 0 };
  return [
    {
      ...base, id: 'meal-a', code: 'A', emoji: '🍛', sortOrder: 0,
      name: "Mom's home cooking",
      description: 'The main event — home food, eaten once and enjoyed properly. Load the protein and veg first, rice/roti to appetite.',
      plate: '½ veg + dal · ¼ protein (chicken/egg/fish/paneer) · ¼ rice or roti',
      variations: ['Chicken curry + rice + salad', 'Egg curry + roti + sabzi', 'Fish curry + rice + greens', 'Paneer sabzi + dal + roti'],
      staples: ['Chicken / eggs / fish / paneer', 'Rice & roti flour', 'Dal & lentils', 'Seasonal vegetables', 'Salad greens, cucumber, lemon']
    },
    {
      ...base, id: 'meal-b', code: 'B', emoji: '🍳', sortOrder: 1,
      name: 'High-protein plate',
      description: 'Protein-forward plate for training days — eggs, chicken or paneer with a big salad and something fermented.',
      plate: 'Palm-and-a-half of protein · big salad · curd/raita · small carb if hungry',
      variations: ['Masala omelette (4 eggs) + salad + curd', 'Grilled chicken + greens + raita', 'Paneer bhurji + salad', 'Tuna/egg salad plate'],
      staples: ['Eggs (a tray)', 'Chicken breast / paneer', 'Curd / Greek yogurt', 'Salad greens & tomatoes']
    },
    {
      ...base, id: 'meal-c', code: 'C', emoji: '🍲', sortOrder: 2,
      name: 'Light soup + protein',
      description: 'Lighter day: a hearty soup or rasam/sambar bowl with a protein anchor. Good after a feast day.',
      plate: 'Big soup bowl · protein anchor (eggs/tofu/chicken) · veg on the side',
      variations: ['Chicken soup + boiled eggs', 'Sambar + tofu/paneer + veg', 'Rasam + egg drop + greens', 'Lentil soup + curd'],
      staples: ['Soup vegetables (carrot, beans, pumpkin)', 'Tofu / paneer', 'Eggs', 'Rasam/sambar spices, tamarind']
    },
    {
      ...base, id: 'meal-d', code: 'D', emoji: '🎉', sortOrder: 3,
      name: 'Feast / flex',
      description: 'Social meals, eating out, celebrations. Planned flex beats unplanned drift — enjoy it, log it, move on.',
      plate: 'Whatever the occasion serves · protein first when you can · stop at comfortably full',
      variations: ['Family feast', 'Eating out', 'Festival / birthday meal', 'Travel day best-available'],
      staples: [],
      flex: true
    }
  ];
}

export function defaultDietSettings(userId: string, now = Date.now()): DietSettings {
  return {
    id: 'diet',
    userId,
    createdAt: now,
    updatedAt: now,
    windowStart: '18:00',
    windowHours: 2,
    // Mon..Sun: A B A B A D C — home cooking + protein plate alternate,
    // Saturday flex, Sunday light.
    rotation: ['meal-a', 'meal-b', 'meal-a', 'meal-b', 'meal-a', 'meal-d', 'meal-c'],
    proteinPerKg: 1.6,
    extraStaples: []
  };
}

/** Protein target in grams: explicit override > bodyweight × per-kg >
 * a sensible OMAD default. Rounded to the nearest 5g. */
export function proteinTargetG(settings: DietSettings): number {
  if (settings.proteinTargetG && settings.proteinTargetG > 0) return settings.proteinTargetG;
  if (settings.bodyweightKg && settings.bodyweightKg > 0) {
    return Math.round((settings.bodyweightKg * (settings.proteinPerKg || 1.6)) / 5) * 5;
  }
  return 120;
}

export function templateProteinG(template: MealTemplate, settings: DietSettings): number {
  return template.proteinG > 0 ? template.proteinG : proteinTargetG(settings);
}

/** True for the Feast/flex template (eating it is a planned flex). */
export function isFlexTemplate(template: MealTemplate | null | undefined): boolean {
  return template?.flex === true;
}

/** Adherence auto-recorded when the day's template meal is logged:
 * 'flex' for the Feast template (automatic when eaten), else null
 * (the user picks). Flex can always be picked manually on any day. */
export function autoAdherenceForTemplate(
  template: MealTemplate | null | undefined
): DietAdherence | null {
  return isFlexTemplate(template) ? 'flex' : null;
}

/** Short label for a logged adherence (Today card + Diet tab). */
export function adherenceLabel(adherence: DietAdherence): string {
  switch (adherence) {
    case 'kept': return '✓ OMAD kept';
    case 'window': return 'ate in window';
    case 'flex': return '🎉 flex (planned)';
    case 'off-plan': return 'off-plan';
  }
}

/** Template assigned to a date by the Mon..Sun rotation. */
export function templateForDate(
  settings: DietSettings,
  templates: MealTemplate[],
  date: string
): MealTemplate | null {
  const dow = (parseDateKey(date).getDay() + 6) % 7; // Mon=0
  const id = settings.rotation[dow];
  return templates.find((t) => t.id === id) ?? templates[0] ?? null;
}

export interface FastingStatus {
  phase: 'eating' | 'fasting';
  /** When the current phase ends (window close, or window open). */
  phaseEndsAt: Date;
  /** Minutes remaining in the current phase. */
  minutesLeft: number;
  /** During fasting: hours since the last window closed. During
   * eating: hours since the window opened. */
  elapsedHours: number;
  windowStart: Date;
  windowEnd: Date;
}

function windowOn(day: Date, startHHMM: string, hours: number): { start: Date; end: Date } {
  const [h, m] = startHHMM.split(':').map(Number);
  const start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h || 0, m || 0, 0, 0);
  const end = new Date(start.getTime() + Math.max(0.25, Math.min(12, hours)) * 3600_000);
  return { start, end };
}

/** Fasting/eating status at `now`, handling windows that cross
 * midnight (e.g. 23:00 + 2h) and the fast that spans two calendar
 * days. Checks yesterday's, today's and tomorrow's windows. */
export function fastingStatus(settings: DietSettings, now: Date): FastingStatus {
  const windows = [-1, 0, 1].map((offset) => {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
    return windowOn(day, settings.windowStart, settings.windowHours);
  });
  const t = now.getTime();
  for (const w of windows) {
    if (t >= w.start.getTime() && t < w.end.getTime()) {
      return {
        phase: 'eating',
        phaseEndsAt: w.end,
        minutesLeft: Math.ceil((w.end.getTime() - t) / 60_000),
        elapsedHours: (t - w.start.getTime()) / 3600_000,
        windowStart: w.start,
        windowEnd: w.end
      };
    }
  }
  const next = windows.find((w) => w.start.getTime() > t) ?? windows[windows.length - 1];
  const lastEnd = [...windows].reverse().find((w) => w.end.getTime() <= t)?.end
    ?? new Date(next.start.getTime() - 24 * 3600_000);
  return {
    phase: 'fasting',
    phaseEndsAt: next.start,
    minutesLeft: Math.ceil((next.start.getTime() - t) / 60_000),
    elapsedHours: (t - lastEnd.getTime()) / 3600_000,
    windowStart: next.start,
    windowEnd: next.end
  };
}

export function formatCountdown(minutes: number): string {
  if (minutes < 60) return `${minutes}m`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

export interface GroceryItem {
  item: string;
  /** How many days this week use it. */
  days: number;
  fromTemplates: string[];
}

/** Simple shopping list from the week's rotation templates + the
 * user's always-on extra staples. De-duplicated, most-used first. */
export function groceryList(settings: DietSettings, templates: MealTemplate[]): GroceryItem[] {
  const byItem = new Map<string, GroceryItem>();
  const add = (item: string, code: string) => {
    const key = item.trim().toLowerCase();
    if (!key) return;
    const existing = byItem.get(key);
    if (existing) {
      existing.days += 1;
      if (!existing.fromTemplates.includes(code)) existing.fromTemplates.push(code);
    } else {
      byItem.set(key, { item: item.trim(), days: 1, fromTemplates: [code] });
    }
  };
  for (const id of settings.rotation) {
    const template = templates.find((t) => t.id === id);
    if (!template) continue;
    for (const staple of template.staples) add(staple, template.code);
  }
  for (const extra of settings.extraStaples) add(extra, '★');
  return [...byItem.values()].sort((a, b) => b.days - a.days || a.item.localeCompare(b.item));
}

export interface DietAdherenceSummary {
  loggedDays: number;
  kept: number;
  window: number;
  /** Planned flex days: counted on-track, shown separately. */
  flex: number;
  offPlan: number;
  /** kept+window+flex as % of logged days (kind framing). */
  onTrackPercent: number;
}

export function dietAdherence(logs: DietLog[], today: string, days = 7): DietAdherenceSummary {
  const from = shiftDateKey(today, -(days - 1));
  const inRange = logs.filter((l) => l.day >= from && l.day <= today);
  const kept = inRange.filter((l) => l.adherence === 'kept').length;
  const window = inRange.filter((l) => l.adherence === 'window').length;
  const flex = inRange.filter((l) => l.adherence === 'flex').length;
  const offPlan = inRange.filter((l) => l.adherence === 'off-plan').length;
  const loggedDays = inRange.length;
  return {
    loggedDays,
    kept,
    window,
    flex,
    offPlan,
    onTrackPercent: loggedDays ? Math.round(((kept + window + flex) / loggedDays) * 100) : 0
  };
}

export const DIET_CAUTION =
  'General information only, not medical advice. OMAD/fasting is not for everyone — ' +
  'check with your clinician first if you have diabetes, are on glucose/blood-pressure ' +
  'medication, are pregnant, or have a history of eating disorders. During the fast: ' +
  'water freely, and electrolytes (sodium, potassium, magnesium) help many people — ' +
  'a pinch of salt in water or an electrolyte drink if you feel headachy or flat. ' +
  'Break the fast gently and stop if you feel unwell.';
