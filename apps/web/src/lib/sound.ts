/** Timer sounds: ONE beep for every timer — prep countdowns, 10s
 * ticks, completions — differentiated only by duration (short tick
 * vs long start/finish). The earlier voiced number clips were
 * retired (the "1" clip glitched, and spoken-vs-beep timers felt
 * inconsistent across exercise and Fit Test screens). Stop paths
 * call stopCountdownSounds so a sounding beep is cut immediately. */
export const PREP_SEC = 10;
export const BEEP_HZ = 880;

let audioCtx: AudioContext | null = null;
const activeOscillators = new Set<OscillatorNode>();

export function tickBeep(freq = BEEP_HZ, dur = 0.08): void {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    audioCtx ??= new Ctx();
    if (audioCtx.state === 'suspended') void audioCtx.resume().catch(() => {});
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.frequency.value = freq;
    osc.type = 'sine';
    gain.gain.value = 0.15;
    osc.connect(gain).connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + dur);
    activeOscillators.add(osc);
    osc.onended = () => activeOscillators.delete(osc);
  } catch { /* audio unavailable (autoplay policy etc.) */ }
}

/** Prep-countdown cue: short beep each second (10..1), long beep at 0 (start). */
export function playCountdownNumber(n: number, enabled = true): void {
  if (!enabled) return;
  if (n <= 0) tickBeep(BEEP_HZ, 0.25);
  else tickBeep(BEEP_HZ, 0.08);
}

/** Silence everything now: stop any beep still sounding. Every
 * Stop/cancel path must call this — clearing the interval alone
 * left the current cue playing out. */
export function stopCountdownSounds(): void {
  for (const osc of [...activeOscillators]) {
    try { osc.stop(); } catch { /* beep already ended */ }
  }
  activeOscillators.clear();
}
