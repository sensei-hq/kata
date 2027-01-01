import { describe, expect, it } from 'vitest';
import { composeLoad, splitLoad } from './load';

// Weights/resistance rides inside the variant label ("Standard · Heavy")
// so session records/history keep one string; tile-art lookups strip it.
describe('splitLoad', () => {
  it('plain variant has no load', () => {
    expect(splitLoad('Standard', 'Standard')).toEqual({ form: 'Standard', load: 'None' });
  });

  it('suffix load is split off', () => {
    expect(splitLoad('Standard · Heavy', 'Standard')).toEqual({ form: 'Standard', load: 'Heavy' });
  });

  it('unknown suffix stays part of the form', () => {
    expect(splitLoad('Horse stance (kiba-dachi)', 'Horse stance (kiba-dachi)')).toEqual({
      form: 'Horse stance (kiba-dachi)',
      load: 'None'
    });
    expect(splitLoad('Up-and-down plank', 'Up-and-down plank').load).toBe('None');
  });

  it('falls back when variant is undefined', () => {
    expect(splitLoad(undefined, 'Knee')).toEqual({ form: 'Knee', load: 'None' });
  });
});

describe('composeLoad', () => {
  it('None leaves the form untouched', () => {
    expect(composeLoad('Knee', 'None')).toBe('Knee');
  });

  it('round-trips through splitLoad', () => {
    expect(splitLoad(composeLoad('Goblet', 'Moderate'), 'Goblet')).toEqual({
      form: 'Goblet',
      load: 'Moderate'
    });
  });
});
