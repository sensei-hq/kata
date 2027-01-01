import { describe, expect, it } from 'vitest';
import { convertSpeed, defaultUnitsForLocale, resolveUnits, speedFromMileSec, speedLabel, systemForUnits, unitsForSystem } from './units';

describe('units', () => {
  it('locale defaults: US imperial, others metric', () => {
    expect(defaultUnitsForLocale('en-US')).toEqual({ weight: 'lb', tape: 'in', distance: 'mi' });
    expect(defaultUnitsForLocale('en-GB')).toEqual({ weight: 'kg', tape: 'cm', distance: 'km' });
    expect(defaultUnitsForLocale('de-DE').tape).toBe('cm');
    expect(defaultUnitsForLocale('hi-IN').weight).toBe('kg');
  });
  it('system round-trips', () => {
    expect(systemForUnits(unitsForSystem('metric'))).toBe('metric');
    expect(systemForUnits(unitsForSystem('imperial'))).toBe('imperial');
  });
  it('resolveUnits fills missing fields', () => {
    const u = resolveUnits({ tape: 'in' });
    expect(u.tape).toBe('in');
    expect(['kg', 'lb']).toContain(u.weight);
  });
  it('speed conversion and mile pace', () => {
    expect(speedLabel('mi')).toBe('mph');
    expect(speedLabel('km')).toBe('km/h');
    expect(speedFromMileSec(1020, 'mi')).toBeCloseTo(3.53, 1);
    expect(speedFromMileSec(1020, 'km')).toBeCloseTo(5.68, 1);
    expect(convertSpeed(4, 'mi', 'km')).toBeCloseTo(6.437, 2);
    expect(convertSpeed(6.437, 'km', 'mi')).toBeCloseTo(4, 1);
  });
});
