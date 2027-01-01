<script lang="ts">
  import CheckBold from '~icons/solar/check-bold';
  import AltArrowRightBold from '~icons/solar/alt-arrow-right-bold';
  /** One card for every planned thing — exercise, video track, or
   * fit test — so Today/Week/Month program groups look and behave
   * the same. The whole card is the tap target (opens the item's
   * start surface); locked items render inert. Badges carry the
   * media kind (Exercise/Video/Fit Test) and filler-vs-regular. */
  let {
    kind,
    title,
    subtitle = undefined,
    artSrc = undefined,
    artTint = 'c-warm',
    mediaLabel,
    filler = false,
    status = 'scheduled',
    countLabel = undefined,
    groupLabel = undefined,
    progressPct = undefined,
    statusNote = undefined,
    ariaLabel,
    onOpen = undefined
  }: {
    kind: 'exercise' | 'video' | 'test';
    title: string;
    subtitle?: string;
    /** Chibi tile (exercise) or poster (video: video cover, else program poster). */
    artSrc?: string;
    artTint?: string;
    mediaLabel: string;
    filler?: boolean;
    status?: 'done' | 'partial' | 'scheduled' | 'locked';
    countLabel?: string;
    /** Program footer label (e.g. 'Daily 108') rendered small at the card foot. */
    groupLabel?: string;
    progressPct?: number;
    statusNote?: string;
    ariaLabel: string;
    onOpen?: () => void;
  } = $props();

  const interactive = $derived(!!onOpen && status !== 'locked');
</script>

{#snippet body()}
  <span class="plan-art" style="--tile-tint:var(--{artTint})" aria-hidden="true">
    {#if artSrc}<img class="mascot" src={artSrc} width="480" height="480" loading="lazy" decoding="async" alt="" />{/if}
  </span>
  <span class="plan-main">
    <span class="plan-title-row">
    <span class="plan-name">{title}{#if status === 'done'} <span class="ok"><CheckBold class="app-icon" width="1em" height="1em" aria-hidden="true" /></span>{/if}</span>
    <span class="plan-tags" aria-hidden="true">
      <span class="plan-tag" title={mediaLabel}>
        {#if kind === 'video'}
          <svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
        {:else if kind === 'test'}
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9" /><path d="m8.5 12.5 2.5 2.5 4.5-5" /></svg>
        {:else}
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M22 12h-4l-3 9L9 3l-3 9H2" /></svg>
        {/if}
      </span>
      {#if filler}<span class="plan-tag is-filler" title="Filler"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3l7 9-7 9-7-9z" /></svg></span>{/if}
      {#if status === 'partial'}<span class="plan-tag is-partial" title="Partial"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="9" /><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" stroke="none" /></svg></span>{/if}
    </span>
    </span>
    {#if subtitle}<span class="sub plan-sub">{subtitle}</span>{/if}
    {#if statusNote}<span class="sub plan-note">{statusNote}</span>{/if}
  </span>
  {#if countLabel || progressPct !== undefined || groupLabel}
    <span class="plan-foot">
      {#if groupLabel}<span class="plan-group-label">{groupLabel}</span>{/if}
      <span class="plan-score">
        {#if progressPct !== undefined}
          <span class="coin-stack" aria-hidden="true">{#each Array(10) as _, i}<span class="coin {i < Math.round(Math.min(100, Math.max(0, progressPct)) / 10) ? 'on' : ''}"></span>{/each}</span>
        {/if}
        {#if countLabel}<span class="plan-count">{countLabel}</span>{/if}
      </span>
    </span>
  {/if}
  {#if interactive}<span class="chev" aria-hidden="true"><AltArrowRightBold class="app-icon" width="18" height="18" aria-hidden="true" /></span>{/if}
{/snippet}

{#if interactive}
  <button class="plan-card kind-{kind} st-{status}" onclick={onOpen} aria-label={ariaLabel}>{@render body()}</button>
{:else}
  <div class="plan-card kind-{kind} st-{status}">{@render body()}</div>
{/if}
