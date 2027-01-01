import { describe, expect, it } from 'vitest';
import { LIBRARY, LIB_CATEGORIES } from './library';
import { DAILY_108 } from './seed';

describe('Exercise Library catalog', () => {
  it('has unique slugs and full tags on every entry', () => {
    const slugs = LIBRARY.map((e) => e.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    expect(LIBRARY.length).toBeGreaterThanOrEqual(60);
    for (const e of LIBRARY) {
      expect(LIB_CATEGORIES.some((c) => c.id === e.category), e.slug).toBe(true);
      expect(['beginner', 'intermediate', 'advanced']).toContain(e.difficulty);
      expect(e.equipment.length, e.slug).toBeGreaterThan(0);
      expect(e.muscles.length, e.slug).toBeGreaterThan(0);
      expect(['strength', 'mobility', 'balance', 'breathing', 'meditation']).toContain(e.type);
      expect('emoji' in e, e.slug).toBe(false);
      expect(e.anim, e.slug).toMatch(/^\/chibi\/anim-[a-z0-9-]+\.webp$/);
      expect(e.cues.length, e.slug).toBeGreaterThan(0);
      expect(e.mistakes.length, e.slug).toBeGreaterThan(0);
      expect(e.progression, e.slug).toBeTruthy();
      expect(e.regression, e.slug).toBeTruthy();
    }
  });

  it('covers all six categories', () => {
    for (const c of LIB_CATEGORIES) {
      expect(LIBRARY.some((e) => e.category === c.id), c.id).toBe(true);
    }
  });

  it('Daily 108 links point at real exercises and variants', () => {
    for (const e of LIBRARY) {
      if (!e.daily108) continue;
      const def = DAILY_108.find((d) => d.id === e.daily108!.exerciseId);
      expect(def, e.slug).toBeTruthy();
      expect(def!.variants, e.slug).toContain(e.daily108!.variant);
    }
  });
});
