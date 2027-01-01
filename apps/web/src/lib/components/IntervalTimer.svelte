<script lang="ts">
  /** On/off interval timer (Tabata & friends) layered over a looping
   * chibi animation: prep → work/rest rounds with beeps on phase
   * changes, auto-complete at the total. Parent logs the session. */
  import { onDestroy } from 'svelte';
  import { intervalTotalSec, phaseAt, type IntervalConfig } from '$lib/intervals';
  import { playCountdownNumber, stopCountdownSounds } from '$lib/sound';

  let {
    config,
    title = '',
    subtitle = '',
    animSrc = null,
    staticSrc = null,
    onComplete = undefined
  }: {
    config: IntervalConfig;
    title?: string;
    subtitle?: string;
    animSrc?: string | null;
    staticSrc?: string | null;
    onComplete?: (elapsedSec: number) => void;
  } = $props();

  let running: boolean = $state(false);
  let elapsedBase: number = $state(0);
  let runningSince: number = $state(0);
  let nowMs: number = $state(0);
  let fired: boolean = $state(false);
  let lastPhaseKey: string = $state('');
  let muted: boolean = $state(false);
  let audio: AudioContext | null = null;

  const elapsed = $derived(elapsedBase + (running ? Math.max(0, (nowMs - runningSince) / 1000) : 0));
  const phase = $derived(phaseAt(elapsed, config));
  const total = $derived(intervalTotalSec(config));

  $effect(() => {
    if (!running) return;
    const iv = setInterval(() => {
      nowMs = Date.now();
    }, 100);
    return () => clearInterval(iv);
  });

  function beep(freq: number, dur = 0.12) {
    if (muted) return;
    try {
      audio ??= new AudioContext();
      const o = audio.createOscillator();
      const g = audio.createGain();
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.12, audio.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + dur);
      o.connect(g).connect(audio.destination);
      o.start();
      o.stop(audio.currentTime + dur);
    } catch {
      // Sound is a nicety; never break the timer over it.
    }
  }

  $effect(() => {
    const k = `${phase.phase}:${phase.round}`;
    if (k !== lastPhaseKey && elapsed > 0) {
      lastPhaseKey = k;
      if (phase.phase === 'work' && phase.round > 1) beep(880);
      else if (phase.phase === 'rest') beep(440);
    }
  });

  let lastPrepSec = -1;
  $effect(() => {
    if (phase.phase === 'work' && lastPrepSec === 1) playCountdownNumber(0, !muted);
    if (phase.phase === 'prep') {
      if (running && phase.phaseLeftSec !== lastPrepSec) {
        lastPrepSec = phase.phaseLeftSec;
        playCountdownNumber(phase.phaseLeftSec, !muted);
      }
    } else {
      lastPrepSec = -1;
    }
  });

  $effect(() => {
    if (phase.phase === 'done' && elapsed > 0 && !fired) {
      fired = true;
      beep(660, 0.25);
      onComplete?.(Math.round(elapsed));
    }
  });

  function start() {
    if (phase.phase === 'done') reset();
    running = true;
    runningSince = Date.now();
    nowMs = runningSince;
  }
  function pause() {
    if (!running) return;
    elapsedBase = elapsed;
    running = false;
    stopCountdownSounds();
  }
  function reset() {
    running = false;
    elapsedBase = 0;
    fired = false;
    lastPhaseKey = '';
    stopCountdownSounds();
  }
  function toggleMute() {
    muted = !muted;
    if (muted) stopCountdownSounds();
  }
  onDestroy(() => stopCountdownSounds());
  function mmss(sec: number): string {
    const s = Math.max(0, Math.ceil(sec));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }
</script>

<div class="interval-card phase-{phase.phase}">
  <div class="interval-head">
    <span class="tag">{phase.phase === 'done' ? 'Done' : phase.phase === 'work' ? 'Work' : phase.phase === 'rest' ? 'Rest' : 'Get ready'}</span>
    <span class="sub">Round {Math.min(phase.round, config.rounds)} of {config.rounds}</span>
  </div>
  {#if title}<h3 style="margin:8px 0 2px">{title}</h3>{/if}
  {#if subtitle}<div class="sub">{subtitle}</div>{/if}
  <div class="interval-stage">
    {#if animSrc}
      <img
        class="interval-anim"
        src={animSrc}
        alt=""
        aria-hidden="true"
        onerror={(e) => ((e.currentTarget as HTMLImageElement).style.display = 'none')}
      />
    {/if}
    {#if staticSrc}
      <img class="interval-static" src={staticSrc} alt="" aria-hidden="true" loading="lazy" decoding="async" />
    {/if}
    <div class="interval-count">{phase.phase === 'done' ? '✓' : mmss(phase.phaseLeftSec)}</div>
  </div>
  <div class="bar" aria-hidden="true"><div class="fill" style="width:{total ? Math.min(100, (elapsed / total) * 100) : 0}%"></div></div>
  {#if config.rounds <= 24}
    <div class="interval-dots" aria-hidden="true">
      {#each Array.from({ length: config.rounds }) as _, i (i)}
        <span class="dot {phase.phase === 'done' || i + 1 < phase.round || (i + 1 === phase.round && phase.phase === 'rest') ? 'done' : i + 1 === phase.round ? 'now' : ''}"></span>
      {/each}
    </div>
  {/if}
  <div class="row interval-controls">
    {#if running}
      <button class="btn" onclick={pause}>Pause</button>
    {:else}
      <button class="btn" onclick={start}>{phase.phase === 'done' ? 'Again' : elapsed > 0 ? 'Resume' : 'Start'}</button>
    {/if}
    <button class="btn2" onclick={reset}>Reset</button>
    <button class="btn2" aria-pressed={!muted} onclick={toggleMute}>{muted ? 'Sound off' : 'Sound on'}</button>
  </div>
  <div class="sub" style="margin-top:8px">{config.workSec}s work · {config.restSec}s rest · {config.rounds} rounds · {mmss(total)} total</div>
</div>
