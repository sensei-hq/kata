import { describe, expect, it } from 'vitest';
import { countdownClipName, PREP_SEC } from './sound';

describe('countdown sounds', () => {
  it('prep is 10 seconds', () => {
    expect(PREP_SEC).toBe(10);
  });
  it('voice clip names cover 10..1 plus the start cue', () => {
    expect(countdownClipName(10)).toBe('countdown-10.mp3');
    expect(countdownClipName(1)).toBe('countdown-1.mp3');
    expect(countdownClipName(0)).toBe('start.mp3');
  });
});
