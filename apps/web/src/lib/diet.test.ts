import { describe, expect, it } from 'vitest';
import {
  autoAdherenceForTemplate, defaultDietSettings, dietAdherence, fastingStatus,
  formatCountdown, groceryList, isFlexTemplate, proteinTargetG,
  seedMealTemplates, templateForDate,
  type DietLog
} from './diet';

const settings = defaultDietSettings('local-jerry', 0);
const templates = seedMealTemplates('local-jerry', 0);

describe('fasting window math', () => {
  it('evening window: fasting before, eating inside, fasting after', () => {
    const before = fastingStatus(settings, new Date(2027, 0, 5, 12, 0));
    expect(before.phase).toBe('fasting');
    expect(before.minutesLeft).toBe(360); // opens 18:00
    expect(before.elapsedHours).toBeCloseTo(16); // since yesterday 20:00 close

    const inside = fastingStatus(settings, new Date(2027, 0, 5, 19, 30));
    expect(inside.phase).toBe('eating');
    expect(inside.minutesLeft).toBe(30);

    const after = fastingStatus(settings, new Date(2027, 0, 5, 22, 0));
    expect(after.phase).toBe('fasting');
    expect(after.elapsedHours).toBeCloseTo(2);
    expect(after.minutesLeft).toBe(20 * 60);
  });

  it('window crossing midnight (23:00 + 2h)', () => {
    const late = { ...settings, windowStart: '23:00', windowHours: 2 };
    const inside = fastingStatus(late, new Date(2027, 0, 6, 0, 30));
    expect(inside.phase).toBe('eating');
    expect(inside.minutesLeft).toBe(30);
    const morning = fastingStatus(late, new Date(2027, 0, 6, 8, 0));
    expect(morning.phase).toBe('fasting');
    expect(morning.elapsedHours).toBeCloseTo(7); // closed 01:00
    expect(morning.minutesLeft).toBe(15 * 60); // opens 23:00
  });

  it('formatCountdown', () => {
    expect(formatCountdown(45)).toBe('45m');
    expect(formatCountdown(60)).toBe('1h');
    expect(formatCountdown(95)).toBe('1h 35m');
  });
});

describe('rotation + protein + groceries', () => {
  it('default rotation maps Mon..Sun', () => {
    // 2027-01-04 Monday → A, 2027-01-09 Saturday → D, 01-10 Sunday → C.
    expect(templateForDate(settings, templates, '2027-01-04')?.code).toBe('A');
    expect(templateForDate(settings, templates, '2027-01-05')?.code).toBe('B');
    expect(templateForDate(settings, templates, '2027-01-09')?.code).toBe('D');
    expect(templateForDate(settings, templates, '2027-01-10')?.code).toBe('C');
  });

  it('protein target: override > bodyweight-derived > default', () => {
    expect(proteinTargetG(settings)).toBe(120);
    expect(proteinTargetG({ ...settings, bodyweightKg: 90 })).toBe(145); // 90×1.6=144→145
    expect(proteinTargetG({ ...settings, bodyweightKg: 90, proteinTargetG: 160 })).toBe(160);
  });

  it('grocery list aggregates staples across the week', () => {
    const list = groceryList({ ...settings, extraStaples: ['Coffee'] }, templates);
    const eggs = list.find((i) => i.item.toLowerCase().includes('eggs (a tray)'));
    expect(eggs?.days).toBe(2); // B twice a week
    expect(list.find((i) => i.item === 'Coffee')?.fromTemplates).toEqual(['★']);
    // Most-used first.
    expect(list[0].days).toBeGreaterThanOrEqual(list[list.length - 1].days);
  });

  it('adherence summary is kind-framed', () => {
    const logs: DietLog[] = [
      { id: '1', userId: 'u', createdAt: 1, updatedAt: 1, day: '2027-01-05', adherence: 'kept' },
      { id: '2', userId: 'u', createdAt: 2, updatedAt: 2, day: '2027-01-06', adherence: 'window' },
      { id: '3', userId: 'u', createdAt: 3, updatedAt: 3, day: '2027-01-07', adherence: 'off-plan' },
      { id: '4', userId: 'u', createdAt: 4, updatedAt: 4, day: '2026-12-01', adherence: 'kept' }
    ];
    const s = dietAdherence(logs, '2027-01-07', 7);
    expect(s.loggedDays).toBe(3);
    expect(s.onTrackPercent).toBe(67);
  });

  it('flex template auto-logs flex; others do not', () => {
    const feast = templates.find((t) => t.id === 'meal-d')!;
    const home = templates.find((t) => t.id === 'meal-a')!;
    expect(isFlexTemplate(feast)).toBe(true);
    expect(isFlexTemplate(home)).toBe(false);
    expect(isFlexTemplate(null)).toBe(false);
    expect(autoAdherenceForTemplate(feast)).toBe('flex');
    expect(autoAdherenceForTemplate(home)).toBeNull();
    expect(autoAdherenceForTemplate(null)).toBeNull();
  });

  it('flex counts on-track and is counted separately', () => {
    const logs: DietLog[] = [
      { id: '1', userId: 'u', createdAt: 1, updatedAt: 1, day: '2027-01-05', adherence: 'kept' },
      { id: '2', userId: 'u', createdAt: 1, updatedAt: 1, day: '2027-01-06', adherence: 'flex' },
      { id: '3', userId: 'u', createdAt: 1, updatedAt: 1, day: '2027-01-07', adherence: 'off-plan' }
    ];
    const s = dietAdherence(logs, '2027-01-07', 7);
    expect(s.flex).toBe(1);
    expect(s.onTrackPercent).toBe(67);
  });
});
