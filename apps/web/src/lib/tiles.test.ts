import { describe, expect, it } from 'vitest';
import { LIBRARY, LIB_CATEGORIES } from './library';
import { DAILY_108 } from './seed';
import { seedPrograms, futurePrograms } from './plan';
import {
  ABS_VARIANT_TILES, EXERCISE_TILES, LIB_CATEGORY_TILES, PROGRAM_TILES,
  absVariantTile, categoryTile, exerciseTile, libraryTile, programTile,
  type TileArt
} from './tiles';

// Pictographic emoji ranges — tile art must never be one of these.
const EMOJI_RE = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/u;
const CHIBI_RE = /^\/chibi\/[a-z0-9-]+\.webp$/;

const STATIC_FILES = new Set(
  Object.keys(import.meta.glob('../../static/chibi/*.webp')).map((k) => k.replace('../../static', ''))
);

function expectChibi(tile: TileArt, label: string) {
  expect(tile.staticSrc, label).toMatch(CHIBI_RE);
  expect(EMOJI_RE.test(tile.staticSrc), label).toBe(false);
  expect(tile.tint, label).toBeTruthy();
  expect(['Lin', 'Shao'], label).toContain(tile.who);
  // Static art must be a real file (loops may land in later batches).
  expect(STATIC_FILES.has(tile.staticSrc), `${label}: ${tile.staticSrc}`).toBe(true);
  if (tile.animSrc) expect(tile.animSrc, label).toMatch(CHIBI_RE);
}

describe('chibi-only tile mapping', () => {
  it('every Daily 108 exercise and variant resolves to chibi art', () => {
    for (const def of DAILY_108) {
      expectChibi(exerciseTile(def.id), def.id);
      for (const v of def.variants) expectChibi(exerciseTile(def.id, v), `${def.id}:${v}`);
    }
    for (const [id, tile] of Object.entries(EXERCISE_TILES)) expectChibi(tile, id);
  });

  it('every Abs variant has a tile (incl. no-loop crunches/hanging)', () => {
    const abs = DAILY_108.find((d) => d.id === 'abs')!;
    for (const v of abs.variants) {
      expect(ABS_VARIANT_TILES[v], v).toBeTruthy();
      expectChibi(absVariantTile(v), v);
    }
  });

  it('every Library entry and category resolves to chibi art, no emoji', () => {
    for (const c of LIB_CATEGORIES) expectChibi(categoryTile(c.id), c.id);
    for (const e of LIBRARY) {
      const tile = libraryTile(e);
      expectChibi(tile, e.slug);
      expect(tile.animSrc, e.slug).toBe(e.anim);
      expect('emoji' in e, e.slug).toBe(false);
    }
    for (const [cat, tile] of Object.entries(LIB_CATEGORY_TILES)) expectChibi(tile, cat);
  });

  it('every program cover resolves to chibi art', () => {
    for (const p of [...seedPrograms(), ...futurePrograms()]) {
      expect(PROGRAM_TILES[p.slug], p.slug).toBeTruthy();
      expectChibi(programTile(p.slug), p.slug);
    }
  });

  it('unknown ids fall back to a chibi, never emoji/undefined', () => {
    expectChibi(exerciseTile(undefined), 'undefined exercise');
    expectChibi(exerciseTile('nope', 'nope'), 'unknown exercise');
    expectChibi(absVariantTile('nope'), 'unknown abs variant');
    expectChibi(programTile(undefined), 'undefined program');
    expectChibi(programTile('nope'), 'unknown program');
  });
});
