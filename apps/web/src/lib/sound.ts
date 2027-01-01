/** Countdown/start sounds: stored ElevenLabs voice clips
 * (static/sounds/countdown-N.mp3 + start.mp3, generated once —
 * the API key never ships) with oscillator tick fallback when
 * audio is unavailable or fails to load. */

export const PREP_SEC = 10;

export function countdownClipName(n: number): string {
  return n <= 0 ? 'start.mp3' : `countdown-${n}.mp3`;
}

const clipCache = new Map<string, HTMLAudioElement>();
let audioCtx: AudioContext | null = null;

function clipUrl(name: string): string {
  const base = import.meta.env.BASE_URL ?? '';
  return `${base}/sounds/${name}`;
}

function playClip(name: string, fallback: () => void): void {
  try {
    let a = clipCache.get(name);
    if (!a) {
      a = new Audio(clipUrl(name));
      a.preload = 'auto';
      clipCache.set(name, a);
    }
    a.currentTime = 0;
    void a.play().catch(fallback);
  } catch {
    fallback();
  }
}

/** Short oscillator tick (interval marks, fallbacks). */
export function tickBeep(freq = 880, dur = 0.08): void {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    audioCtx ??= new Ctx();
    if (audioCtx.state === 'suspended') void audioCtx.resume();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.frequency.value = freq;
    osc.type = 'sine';
    gain.gain.setValueAtTime(0.12, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + dur);
  } catch { /* audio unavailable — visual countdown still runs */ }
}

/** Voice number for a prep-countdown second (10..1), or the start cue at 0. */
export function playCountdownNumber(n: number, enabled = true): void {
  if (!enabled) return;
  playClip(countdownClipName(n), () => tickBeep(n <= 0 ? 1320 : 880, n <= 0 ? 0.25 : 0.08));
}
