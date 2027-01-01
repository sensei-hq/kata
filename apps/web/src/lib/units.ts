/** User unit preferences (profile-level, global): weight, tape and
 * distance/speed units. Canonical storage stays kg / cm / seconds;
 * these only drive display and entry. Defaults follow locale:
 * imperial for US/LR/MM regions, metric elsewhere. */

export type UnitSystem = 'metric' | 'imperial';

export interface UnitsPref {
  weight: 'kg' | 'lb';
  tape: 'cm' | 'in';
  distance: 'km' | 'mi';
}

export const IMPERIAL_REGIONS = new Set(['US', 'LR', 'MM']);

export function unitsForSystem(system: UnitSystem): UnitsPref {
  return system === 'imperial'
    ? { weight: 'lb', tape: 'in', distance: 'mi' }
    : { weight: 'kg', tape: 'cm', distance: 'km' };
}

/** The coarse system a (possibly mixed) preference mostly follows — weight decides. */
export function systemForUnits(u: UnitsPref): UnitSystem {
  return u.weight === 'lb' ? 'imperial' : 'metric';
}

export function defaultUnitsForLocale(locale?: string): UnitsPref {
  const loc = locale ?? Intl.DateTimeFormat().resolvedOptions().locale ?? 'en-US';
  let region = '';
  try {
    region = new Intl.Locale(loc).region ?? '';
  } catch {
    region = loc.split(/[-_]/)[1] ?? '';
  }
  return unitsForSystem(IMPERIAL_REGIONS.has(region.toUpperCase()) ? 'imperial' : 'metric');
}

/** Fill any missing fields from the locale default. */
export function resolveUnits(u?: Partial<UnitsPref> | null): UnitsPref {
  const d = defaultUnitsForLocale();
  return {
    weight: u?.weight ?? d.weight,
    tape: u?.tape ?? d.tape,
    distance: u?.distance ?? d.distance
  };
}

export function speedLabel(distance: UnitsPref['distance']): string {
  return distance === 'mi' ? 'mph' : 'km/h';
}

/** Speed over exactly 1 mile in `sec` seconds, expressed per preference. */
export function speedFromMileSec(sec: number, distance: UnitsPref['distance']): number {
  if (!(sec > 0)) return 0;
  const mph = 3600 / sec;
  return distance === 'mi' ? mph : mph * 1.60934;
}

export function convertSpeed(value: number, from: UnitsPref['distance'], to: UnitsPref['distance']): number {
  if (from === to) return value;
  return from === 'mi' ? value * 1.60934 : value / 1.60934;
}
