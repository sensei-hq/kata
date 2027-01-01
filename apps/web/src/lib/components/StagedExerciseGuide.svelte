<script lang="ts">
  /** Generic staged-exercise guide (DR-28): numbered step-through with
   * names/cues/breath, stage strip, optional auto-advance pace and
   * per-stage chibi anims. Defaults render Surya Namaskar's 12 stages;
   * any multi-stage (or single-stage) exercise can be passed via props. */
  import { SURYA_STAGES, leadLegForRound } from '$lib/surya';
  import type { StageDef } from '$lib/seed';
  import { assetUrl } from '$lib/assets';

  const DEFAULT_STAGES: StageDef[] = SURYA_STAGES.map((s) => ({
    name: s.english,
    sanskrit: s.sanskrit,
    cue: s.cue,
    breath: s.breath,
    ...(s.leadLeg ? { leadLeg: true } : {})
  }));

  let {
    variant = 'card',
    playing = true,
    showPace = false,
    showStrip = true,
    stages = DEFAULT_STAGES,
    title = 'Surya Namaskar',
    fallbackAnim = 'anim-surya.webp',
    referenceUrl = '',
    showAnim = false,
    stageIdx = $bindable(0)
  }: {
    variant?: 'card' | 'focus';
    /** Stage sequence (defaults to Surya's 12). One stage = single-loop exercise. */
    stages?: StageDef[];
    title?: string;
    /** Loop used when a stage carries no anim (or its anim fails). */
    fallbackAnim?: string;
    /** Optional external reference-sequence link. */
    referenceUrl?: string;
    /** Render the per-stage chibi anim above the stage text. */
    showAnim?: boolean;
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
  let failedSrcs = $state<string[]>([]);
  const stageAnimSrc = $derived(stage.anim ? assetUrl(stage.anim) : assetUrl(fallbackAnim));
  const shownAnimSrc = $derived(failedSrcs.includes(stageAnimSrc) ? assetUrl(fallbackAnim) : stageAnimSrc);
  function onAnimError() {
    if (!failedSrcs.includes(shownAnimSrc)) failedSrcs = [...failedSrcs, shownAnimSrc];
  }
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

<div class="staged-guide {variant === 'focus' ? 'staged-guide-focus' : ''}" aria-label="{title} {stages.length}-stage guide">
  <div class="staged-head">
    <span class="staged-title">{title} · {stages.length} stages</span>
    <span class="staged-round">Round {round}{#if stages.some((s) => s.leadLeg)} · {leadLeg} leg leads{/if}</span>
  </div>

  {#if showAnim}
    <div class="staged-media" aria-hidden="true">
      <img class="mascot mascot-anim-img" src={shownAnimSrc} width="480" height="480" loading="lazy" decoding="async" alt="" onerror={onAnimError} />
    </div>
  {/if}

  {#if showStrip && stages.length > 1}
    <div class="staged-strip" role="group" aria-label="Stage 1 to {stages.length}">
      {#each stages as s, i (i)}
        <button
          class="staged-dot {i === stageIdx ? 'on' : ''} {i < stageIdx ? 'done' : ''}"
          aria-label="Stage {i + 1}: {s.name}"
          aria-current={i === stageIdx ? 'step' : undefined}
          onclick={() => goTo(i)}
        >{i + 1}</button>
      {/each}
    </div>
  {/if}

  <div class="staged-stage" aria-live="polite">
    <div class="staged-stage-num" aria-hidden="true">{stageIdx + 1}<span>/{stages.length}</span></div>
    <div class="staged-stage-main">
      {#if stage.sanskrit}<div class="staged-sanskrit">{stage.sanskrit}</div>{/if}
      <div class="staged-english">{stage.name}</div>
      {#if stage.cue}<div class="staged-cue">{stage.cue}</div>{/if}
      {#if stage.leadLeg}
        <div class="staged-lead">Lead with the {leadLeg} leg this round — alternate each round.</div>
      {/if}
    </div>
    {#if stage.breath}<span class="staged-breath breath-{stage.breath}">{stage.breath}</span>{/if}
  </div>

  <div class="staged-controls">
    {#if stages.length > 1}<button class="btn2" onclick={() => step(-1)} aria-label="Previous stage">‹ Prev</button>{/if}
    {#if showPace}
      <label class="staged-pace">
        Auto-advance
        <select bind:value={paceSec} aria-label="Auto-advance pace">
          <option value={0}>Off</option>
          <option value={3}>3s / stage</option>
          <option value={5}>5s / stage</option>
          <option value={8}>8s / stage</option>
        </select>
      </label>
    {/if}
    {#if stages.length > 1}<button class="btn2" onclick={() => step(1)} aria-label="Next stage">Next ›</button>{/if}
  </div>

  <div class="staged-note">
    {stages.length > 1 ? `1 round = ${stages.length} stages.` : 'Single-stage exercise — loop with the timer.'}{#if stages.some((s) => s.leadLeg)} Alternate the leading leg each round.{/if}
    The chibi loop is a short preview (a couple of poses) — follow these stages for the full round.
    {#if referenceUrl}<a href={referenceUrl} target="_blank" rel="noopener noreferrer">Watch a reference round ↗</a>{/if}
  </div>
</div>
