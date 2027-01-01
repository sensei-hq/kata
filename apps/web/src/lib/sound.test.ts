import { describe, expect, it, vi } from 'vitest';
import { countdownClipName, playCountdownNumber, PREP_SEC, stopCountdownSounds } from './sound';

describe('countdown sounds', () => {
  it('prep is 10 seconds', () => {
    expect(PREP_SEC).toBe(10);
  });
  it('voice clip names cover 10..1 plus the start cue', () => {
    expect(countdownClipName(10)).toBe('countdown-10.mp3');
    expect(countdownClipName(1)).toBe('countdown-1.mp3');
    expect(countdownClipName(0)).toBe('start.mp3');
  });
  it('stopCountdownSounds pauses a playing voice clip and rewinds it (Stop silences sound)', () => {
    const instances: Array<{ paused: boolean; currentTime: number; play: ReturnType<typeof vi.fn>; pause: ReturnType<typeof vi.fn> }> = [];
    class FakeAudio {
      paused = false;
      currentTime = 3;
      preload = '';
      play = vi.fn(async () => { this.paused = false; });
      pause = vi.fn(() => { this.paused = true; });
      constructor() { instances.push(this); }
    }
    vi.stubGlobal('Audio', FakeAudio);
    try {
      playCountdownNumber(7);
      playCountdownNumber(6);
      expect(instances.length).toBeGreaterThanOrEqual(2);
      expect(instances.every((a) => !a.paused)).toBe(true);
      stopCountdownSounds();
      // Every clip that was started is paused and rewound, so the next
      // play starts the word from the top instead of resuming mid-word.
      for (const a of instances) {
        expect(a.pause).toHaveBeenCalled();
        expect(a.paused).toBe(true);
        expect(a.currentTime).toBe(0);
      }
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
