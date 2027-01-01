import { describe, expect, it } from 'vitest';
import {
  addToWorkout, BUILDER_CATALOG, buildCustomProgram, expandSets, filterLibrary, focusTagsFor,
  moveInWorkout, plannedTotal, removeFromWorkout, updateExercise, type CustomExercise
} from './custom';
import { LIBRARY } from './library';

const ex = (over: Partial<CustomExercise> = {}): CustomExercise => ({
  exerciseId: 'push-ups', variant: 'Standard', sets: 3, reps: 12, pattern: 'flat', ...over
});

describe('expandSets', () => {
  it('flat repeats the same reps', () => {
    expect(expandSets(ex())).toEqual([12, 12, 12]);
  });
  it('descending drops 2 per set, floored at 1', () => {
    expect(expandSets(ex({ pattern: 'descending' }))).toEqual([12, 10, 8]);
    expect(expandSets(ex({ pattern: 'descending', reps: 3, sets: 3 }))).toEqual([3, 1, 1]);
  });
  it('ascending adds 2 per set', () => {
    expect(expandSets(ex({ pattern: 'ascending', reps: 8 }))).toEqual([8, 10, 12]);
  });
  it('clamps sets and reps to sane ranges', () => {
    expect(expandSets(ex({ sets: 0, reps: 0 }))).toEqual([1]);
    expect(plannedTotal(ex({ pattern: 'descending' }))).toBe(30);
  });
});

describe('focus tags + filter', () => {
  it('push-standard is upper + calisthenics', () => {
    const e = LIBRARY.find((x) => x.slug === 'push-standard')!;
    expect(focusTagsFor(e)).toContain('upper');
    expect(focusTagsFor(e)).toContain('calisthenics');
  });
  it('abs-linked entries are core', () => {
    const e = LIBRARY.find((x) => x.daily108?.exerciseId === 'abs')!;
    expect(focusTagsFor(e)).toContain('core');
  });
  it('yoga entries are flexibility', () => {
    const e = LIBRARY.find((x) => x.category === 'yoga')!;
    expect(focusTagsFor(e)).toContain('flexibility');
  });
  it('builder catalog includes squats/lunges pseudo-entries (no library rows)', () => {
    const squat = BUILDER_CATALOG.find((e) => e.daily108?.exerciseId === 'squats');
    expect(squat).toBeTruthy();
    expect(focusTagsFor(squat!)).toContain('lower');
    expect(filterLibrary(BUILDER_CATALOG, 'lower', '').some((e) => e.slug === squat!.slug)).toBe(true);
    expect(filterLibrary(BUILDER_CATALOG, 'all', 'lunges').length).toBeGreaterThan(0);
  });
  it('filter by focus excludes non-matching, query narrows by name', () => {
    const lower = filterLibrary(LIBRARY, 'lower', '');
    expect(lower.some((e) => e.slug === 'push-standard')).toBe(false);
    expect(filterLibrary(LIBRARY, 'all', 'diamond').map((e) => e.slug)).toContain('push-diamond');
  });
});

describe('builder list ops', () => {
  it('adds, dedupes by exercise+variant, removes, moves, patches', () => {
    let list = addToWorkout([], ex());
    list = addToWorkout(list, ex()); // dup ignored
    expect(list).toHaveLength(1);
    list = addToWorkout(list, ex({ exerciseId: 'squats', variant: 'Bodyweight' }));
    expect(list).toHaveLength(2);
    list = moveInWorkout(list, 'squats', -1);
    expect(list[0].exerciseId).toBe('squats');
    list = updateExercise(list, 'squats', { sets: 4, weight: '20 kg' });
    expect(list[0]).toMatchObject({ sets: 4, weight: '20 kg' });
    list = removeFromWorkout(list, 'squats');
    expect(list.map((x) => x.exerciseId)).toEqual(['push-ups']);
  });
});

describe('buildCustomProgram', () => {
  it('creates a custom-kind program stamped to the user, 7-day repeat', () => {
    const p = buildCustomProgram('Morning Strength', [ex()], 'u-test', 5000);
    expect(p.kind).toBe('custom');
    expect(p.slug).toMatch(/^custom-morning-strength/);
    expect(p.name).toBe('Morning Strength');
    expect(p.userId).toBe('u-test');
    expect(p.defaultDurationDays).toBe(7);
    expect(p.customWorkout?.exercises).toHaveLength(1);
    expect(p.status).toBe('available');
  });
});
