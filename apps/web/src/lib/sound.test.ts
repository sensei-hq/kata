import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BEEP_HZ, playCountdownNumber, PREP_SEC, stopCountdownSounds, tickBeep } from './sound';

interface FakeOsc {
  frequency: { value: number };
  type: string;
  onended: ((e: unknown) => void) | null;
  start: ReturnType<typeof vi.fn>;
  stop: ReturnType<typeof vi.fn>;
  connect: ReturnType<typeof vi.fn>;
}

class FakeAudioContext {
  static instances: FakeAudioContext[] = [];
  currentTime = 0;
  state = 'running';
  destination = {};
  oscillators: FakeOsc[] = [];
  constructor() { FakeAudioContext.instances.push(this); }
  resume() { return Promise.resolve(); }
  createOscillator(): FakeOsc {
    const osc: FakeOsc = {
      frequency: { value: 0 }, type: '',
      onended: null,
      start: vi.fn(), stop: vi.fn(),
      connect: vi.fn(() => ({ connect: vi.fn() })),
    };
    this.oscillators.push(osc);
    return osc;
  }
  createGain() {
    return { gain: { value: 0 }, connect: vi.fn(() => ({ connect: vi.fn() })) };
  }
}

function lastOsc(): FakeOsc {
  const ctx = FakeAudioContext.instances[FakeAudioContext.instances.length - 1];
  return ctx.oscillators[ctx.oscillators.length - 1];
}
function oscCount(): number {
  return FakeAudioContext.instances.reduce((n, c) => n + c.oscillators.length, 0);
}

beforeEach(() => {
  // NOTE: do not clear instances — sound.ts holds a module-level
  // AudioContext singleton; clearing would orphan lastOsc().
  vi.stubGlobal('window', { AudioContext: FakeAudioContext });
});

describe('countdown beeps (one beep for every timer)', () => {
  it('prep is 10 seconds', () => {
    expect(PREP_SEC).toBe(10);
  });
  it('seconds 10..1 beep short at BEEP_HZ; 0 is the long start beep', () => {
    playCountdownNumber(10);
    expect(lastOsc().frequency.value).toBe(BEEP_HZ);
    expect(lastOsc().stop).toHaveBeenCalledWith(expect.closeTo(0.08, 5));
    playCountdownNumber(1);
    expect(lastOsc().frequency.value).toBe(BEEP_HZ);
    expect(lastOsc().stop).toHaveBeenCalledWith(expect.closeTo(0.08, 5));
    playCountdownNumber(0);
    expect(lastOsc().frequency.value).toBe(BEEP_HZ);
    expect(lastOsc().stop).toHaveBeenCalledWith(expect.closeTo(0.25, 5));
  });
  it('disabled countdown stays silent', () => {
    const before = oscCount();
    playCountdownNumber(5, false);
    playCountdownNumber(0, false);
    expect(oscCount()).toBe(before);
  });
  it('tickBeep defaults to the single BEEP_HZ', () => {
    tickBeep();
    expect(lastOsc().frequency.value).toBe(BEEP_HZ);
  });
  it('stopCountdownSounds stops every live beep (Stop silences sound)', () => {
    playCountdownNumber(7);
    tickBeep(BEEP_HZ, 0.25);
    const live = lastOsc();
    stopCountdownSounds();
    expect(live.stop).toHaveBeenCalledTimes(2); // scheduled end + stop now
    // Clearing is idempotent: a second stop touches nothing new.
    const before = oscCount();
    stopCountdownSounds();
    expect(oscCount()).toBe(before);
  });
});
