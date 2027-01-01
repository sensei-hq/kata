/** Chibi-only tile art (Jerry, 2026-12-31): exercise / variant / library /
 * program tiles never fall back to emoji. Every tile resolves to Lin/Shao
 * art that already exists in static/chibi — a specific pose where we have
 * one, otherwise the nearest base pose tinted by category. Animated loops
 * layer on top when the file exists; a missing/failed loop falls back to
 * the static chibi, never to an emoji. Small UI glyphs (▶ ✓ ◐ ☾) in
 * buttons/legends are not tile art and stay. */
import type { LibCategory, LibEntry } from './library';
import { assetUrl } from './assets';

export interface TileArt {
  /** Static chibi cutout — always present, always a /chibi/*.webp path. */
  staticSrc: string;
  /** Looping animation, when one is mapped (file may land in a later
   * batch; UI falls back to staticSrc on error). */
  animSrc?: string;
  /** CSS custom-property triplet name for the tile tint, e.g. 'c-warm'. */
  tint: string;
  /** Who is pictured, for alt text / debugging. */
  who: 'Lin' | 'Shao';
}

const LIN = {
  base: assetUrl('lin.webp'),
  stretch: assetUrl('lin-stretch.webp'),
  kick: assetUrl('lin-kick.webp'),
  meditate: assetUrl('lin-meditate.webp'),
  thumbsup: assetUrl('lin-thumbsup.webp')
} as const;

const SHAO = {
  base: assetUrl('shao.webp'),
  pushup: assetUrl('shao-pushup.webp'),
  pullup: assetUrl('shao-pullup.webp'),
  kick: assetUrl('shao-kick.webp'),
  cheer: assetUrl('shao-cheer.webp'),
  tired: assetUrl('shao-tired.webp')
} as const;

/** Daily 108 exercises: nearest existing pose + its loop. */
export const EXERCISE_TILES: Record<string, TileArt> = {
  'surya-namaskar': { staticSrc: LIN.stretch, animSrc: assetUrl('anim-surya.webp'), tint: 'c-calm', who: 'Lin' },
  'push-ups': { staticSrc: SHAO.pushup, animSrc: assetUrl('anim-pushup.webp'), tint: 'c-warm', who: 'Shao' },
  squats: { staticSrc: assetUrl('avatar-shao-3.webp'), animSrc: assetUrl('anim-squat.webp'), tint: 'c-gold-2', who: 'Shao' },
  lunges: { staticSrc: LIN.kick, animSrc: assetUrl('anim-lunge.webp'), tint: 'c-mist-hue', who: 'Lin' },
  'pull-ups': { staticSrc: SHAO.pullup, animSrc: assetUrl('anim-pullup.webp'), tint: 'c-warm-2', who: 'Shao' },
  abs: { staticSrc: assetUrl('avatar-lin-5.webp'), animSrc: assetUrl('anim-abs.webp'), tint: 'c-sky-hue', who: 'Lin' }
};

/** Martial-arts Abs variants. Crunches / hanging leg raises have no loop
 * yet — static chibi carries the tile until their batch lands. */
export const ABS_VARIANT_TILES: Record<string, TileArt> = {
  'Knee strikes (hiza-geri)': { staticSrc: SHAO.kick, animSrc: assetUrl('anim-abs-knee.webp'), tint: 'c-warm', who: 'Shao' },
  'Side leg raises (yoko-geri prep)': { staticSrc: LIN.kick, animSrc: assetUrl('anim-abs-sideleg.webp'), tint: 'c-sky-hue', who: 'Lin' },
  'V-ups': { staticSrc: assetUrl('avatar-shao-5.webp'), animSrc: assetUrl('anim-abs-vup.webp'), tint: 'c-warm-2', who: 'Shao' },
  'Flutter kicks': { staticSrc: LIN.stretch, animSrc: assetUrl('anim-abs-flutter.webp'), tint: 'c-mist-hue', who: 'Lin' },
  'Horse stance (kiba-dachi)': { staticSrc: SHAO.base, animSrc: assetUrl('anim-abs-horse.webp'), tint: 'c-gold-2', who: 'Shao' },
  Crunches: { staticSrc: assetUrl('avatar-shao-4.webp'), tint: 'c-warm', who: 'Shao' },
  'Hanging leg raises': { staticSrc: SHAO.pullup, tint: 'c-warm-2', who: 'Shao' },
  'Standing leg raises': { staticSrc: assetUrl('avatar-lin-4.webp'), animSrc: assetUrl('anim-abs.webp'), tint: 'c-calm', who: 'Lin' }
};

/** Library category base poses — the fallback for entries without a more
 * specific pose, tinted so categories still read apart at a glance. */
export const LIB_CATEGORY_TILES: Record<LibCategory, TileArt> = {
  push: { staticSrc: SHAO.pushup, tint: 'c-warm', who: 'Shao' },
  pull: { staticSrc: SHAO.pullup, tint: 'c-warm-2', who: 'Shao' },
  kickboxing: { staticSrc: SHAO.kick, tint: 'c-gold-2', who: 'Shao' },
  yoga: { staticSrc: LIN.stretch, tint: 'c-calm', who: 'Lin' },
  taichi: { staticSrc: LIN.meditate, tint: 'c-mist-hue', who: 'Lin' },
  breathing: { staticSrc: assetUrl('avatar-lin-3.webp'), tint: 'c-sky-hue', who: 'Lin' }
};

/** Per-entry pose overrides where a nearer chibi exists than the
 * category base (kicks, meditation seats, standing balances…). */
const LIB_SLUG_STATIC: Record<string, string> = {
  'kick-front': LIN.kick,
  'kick-roundhouse': LIN.kick,
  'kick-side': LIN.kick,
  'kick-knee': SHAO.kick,
  'kick-horse': SHAO.base,
  'kick-shadow': SHAO.cheer,
  'yoga-surya': LIN.stretch,
  'yoga-down-dog': LIN.stretch,
  'yoga-cobra': LIN.stretch,
  'yoga-warrior2': LIN.kick,
  'yoga-triangle': LIN.stretch,
  'yoga-tree': LIN.meditate,
  'yoga-chair': assetUrl('avatar-lin-4.webp'),
  'yoga-bridge': LIN.stretch,
  'yoga-pigeon': LIN.meditate,
  'yoga-childs': LIN.meditate,
  'tai-zhan-zhuang': LIN.base,
  'tai-opening': LIN.stretch,
  'tai-cloud-hands': LIN.base,
  'tai-brush-knee': LIN.kick,
  'tai-repulse-monkey': LIN.base,
  'tai-golden-rooster': LIN.kick,
  'tai-parting-mane': LIN.base,
  'tai-closing': LIN.meditate,
  'breath-box': LIN.meditate,
  'breath-478': LIN.meditate,
  'breath-nadi': LIN.meditate,
  'breath-ujjayi': LIN.meditate,
  'breath-bhastrika': SHAO.base,
  'breath-kapalabhati': SHAO.base,
  'breath-sudarshan': LIN.meditate,
  'breath-orbit': LIN.meditate,
  'breath-bodyscan': LIN.meditate,
  'breath-seated': LIN.meditate,
  'push-handstand': SHAO.cheer,
  'push-one-arm': SHAO.pushup,
  'pull-muscle-up': SHAO.pullup,
  'pull-one-arm': SHAO.pullup,
  'pull-dead-hang': SHAO.pullup
};

/** Program cover art by slug (replaces coverEmoji tiles; the persisted
 * coverEmoji field is ignored by the UI). */
export const PROGRAM_TILES: Record<string, TileArt> = {
  'les-mills-combat-hybrid': { staticSrc: LIN.kick, tint: 'c-calm', who: 'Lin' },
  'daily-108': { staticSrc: SHAO.cheer, tint: 'c-warm', who: 'Shao' },
  '21-day-fix-extreme': { staticSrc: assetUrl('avatar-shao-4.webp'), tint: 'c-sky-hue', who: 'Shao' },
  'p90x3-deluxe': { staticSrc: assetUrl('avatar-shao-5.webp'), tint: 'c-warm-2', who: 'Shao' },
  darebee: { staticSrc: SHAO.base, tint: 'c-gold-2', who: 'Shao' },
  'yoga-flow': { staticSrc: LIN.stretch, tint: 'c-calm', who: 'Lin' },
  'tai-chi-qigong': { staticSrc: LIN.meditate, tint: 'c-mist-hue', who: 'Lin' },
  'befit-30-day-six-pack-abs': { staticSrc: SHAO.base, tint: 'c-warm-2', who: 'Shao' },
  'yoga-with-adriene-30-days': { staticSrc: LIN.stretch, tint: 'c-calm', who: 'Lin' },
  '30-day-calisthenics': { staticSrc: LIN.kick, tint: 'c-sky-hue', who: 'Lin' },
  'tabata-challenges': { staticSrc: SHAO.cheer, tint: 'c-warm-2', who: 'Shao' },
  'fitness-blender-workouts': { staticSrc: SHAO.base, tint: 'c-sky-hue', who: 'Shao' },
  'jordan-yeoh-workouts': { staticSrc: SHAO.cheer, tint: 'c-gold-2', who: 'Shao' },
  'zuzka-light-workouts': { staticSrc: LIN.stretch, tint: 'c-calm-2', who: 'Lin' },
  'delauer-30-minute-workouts': { staticSrc: SHAO.base, tint: 'c-warm', who: 'Shao' },
  'leo-moves-30-minute': { staticSrc: LIN.meditate, tint: 'c-mist-hue', who: 'Lin' },
  'military-workouts': { staticSrc: LIN.kick, tint: 'c-warm', who: 'Lin' },
  'full-body-workouts': { staticSrc: SHAO.base, tint: 'c-calm', who: 'Shao' },
  'chair-seated-workouts': { staticSrc: LIN.meditate, tint: 'c-mist-hue', who: 'Lin' },
  'beachbody-programs': { staticSrc: SHAO.cheer, tint: 'c-warm-2', who: 'Shao' },
  'hasfit-workouts': { staticSrc: LIN.meditate, tint: 'c-calm', who: 'Lin' },
  'caroline-girvan-workouts': { staticSrc: SHAO.cheer, tint: 'c-warm-2', who: 'Shao' }
};

import { splitLoad } from './load';

const FALLBACK: TileArt = { staticSrc: SHAO.base, tint: 'c-warm', who: 'Shao' };

/** Tile for a Daily 108 exercise, variant-aware for Abs. Push/pull
 * variants keep the exercise pose (their loops come from the Library
 * mapping); unknown ids still get a chibi, never an emoji. */
export function exerciseTile(exerciseId: string | undefined, variant?: string): TileArt {
  const form = variant ? splitLoad(variant, variant).form : variant;
  if (exerciseId === 'abs' && form && ABS_VARIANT_TILES[form]) return ABS_VARIANT_TILES[form];
  return (exerciseId && EXERCISE_TILES[exerciseId]) || FALLBACK;
}

export function absVariantTile(variant: string): TileArt {
  return ABS_VARIANT_TILES[variant] ?? EXERCISE_TILES.abs;
}

/** Tile for a Library entry: specific pose if mapped, else category
 * base; the entry's loop (anim-lib-<slug> or override) layers on top. */
export function libraryTile(entry: LibEntry): TileArt {
  const base = LIB_CATEGORY_TILES[entry.category] ?? FALLBACK;
  const staticSrc = LIB_SLUG_STATIC[entry.slug] ?? base.staticSrc;
  return {
    staticSrc,
    animSrc: entry.anim,
    tint: base.tint,
    who: staticSrc.includes('lin') ? 'Lin' : 'Shao'
  };
}

export function categoryTile(category: LibCategory): TileArt {
  return LIB_CATEGORY_TILES[category] ?? FALLBACK;
}

export function programTile(slug: string | undefined): TileArt {
  return (slug && PROGRAM_TILES[slug]) || FALLBACK;
}
