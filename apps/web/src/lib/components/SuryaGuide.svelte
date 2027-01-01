<script lang="ts">
  /** Surya Namaskar 12-stage guide: numbered step-through with Sanskrit +
   * English + breath cue, stage strip 1–12, optional auto-advance pace
   * (Focus mode). The current chibi loop only shows a couple of poses —
   * this guide carries the full sequence until the 12-stage animation
   * lands; it never claims the loop shows all stages. */
  import { SURYA_STAGES, SURYA_REFERENCE_URL, leadLegForRound, type SuryaStage } from '$lib/surya';

  let {
    variant = 'card',
    playing = true,
    showPace = false,
    showStrip = true,
    stages = SURYA_STAGES,
    title = 'Surya Namaskar',
    stageIdx = $bindable(0)
  }: {
    variant?: 'card' | 'focus';
    /** Stage sequence (defaults to Surya's 12 — generic staged guide, DR-28). */
    stages?: SuryaStage[];
    title?: string;
    /** Auto-advance only runs while playing (Focus play/pause drives it). */
    playing?: boolean;
    showPace?: boolean;
    /** Stage-dot strip; hide when an external stages pane drives stageIdx. */
    showStrip?: boolean;
    /** Controlled stage index (setup preview/stages share it); internal when unbound. */
    stageIdx?: number;
  } = $props();
  let round = $state(1);
  /** Seconds per stage; 0 = manual step-through only. */
  let paceSec = $state(0);

  const stage = $derived(stages[stageIdx]);
  const wrapStage = (i: number) => ((i % stages.length) + stages.length) % stages.length;
  const leadLeg = $derived(leadLegForRound(round));

  function step(delta: number) {
    const next = stageIdx + delta;
    if (next >= stages.length) round += 1;
    else if (next < 0 && round > 1) round -= 1;
    stageIdx = wrapStage(next);
  }
  function goTo(i: number) {
    stageIdx = wrapStage(i);
  }

  $effect(() => {
    if (!showPace || paceSec <= 0 || !playing) return;
    const id = setInterval(() => step(1), paceSec * 1000);
    return () => clearInterval(id);
  });
</script>

<div class="surya-guide {variant === 'focus' ? 'surya-guide-focus' : ''}" aria-label="{title} {stages.length}-stage guide">
  <div class="surya-head">
    <span class="surya-title">{title} · {stages.length} stages</span>
    <span class="surya-round">Round {round} · {leadLeg} leg leads</span>
  </div>

  {#if showStrip}
    <div class="surya-strip" role="group" aria-label="Stage 1 to {stages.length}">
      {#each stages as s, i (s.n)}
        <button
          class="surya-dot {i === stageIdx ? 'on' : ''} {i < stageIdx ? 'done' : ''}"
          aria-label="Stage {s.n}: {s.sanskrit}"
          aria-current={i === stageIdx ? 'step' : undefined}
          onclick={() => goTo(i)}
        >{s.n}</button>
      {/each}
    </div>
  {/if}

  <div class="surya-stage" aria-live="polite">
    <div class="surya-stage-num" aria-hidden="true">{stage.n}<span>/{stages.length}</span></div>
    <div class="surya-stage-main">
      <div class="surya-sanskrit">{stage.sanskrit}</div>
      <div class="surya-english">{stage.english}</div>
      <div class="surya-cue">{stage.cue}</div>
      {#if stage.leadLeg}
        <div class="surya-lead">Lead with the {leadLeg} leg this round — alternate each round.</div>
      {/if}
    </div>
    <span class="surya-breath breath-{stage.breath}">{stage.breath}</span>
  </div>

  <div class="surya-controls">
    <button class="btn2" onclick={() => step(-1)} aria-label="Previous stage">‹ Prev</button>
    {#if showPace}
      <label class="surya-pace">
        Auto-advance
        <select bind:value={paceSec} aria-label="Auto-advance pace">
          <option value={0}>Off</option>
          <option value={3}>3s / stage</option>
          <option value={5}>5s / stage</option>
          <option value={8}>8s / stage</option>
        </select>
      </label>
    {/if}
    <button class="btn2" onclick={() => step(1)} aria-label="Next stage">Next ›</button>
  </div>

  <div class="surya-note">
    1 round = {stages.length} stages, prayer to prayer; alternate the leading leg each round.
    The chibi loop is a short preview (a couple of poses) — follow these stages for the full round.
    <a href={SURYA_REFERENCE_URL} target="_blank" rel="noopener noreferrer">Watch a reference round ↗</a>
  </div>
</div>
