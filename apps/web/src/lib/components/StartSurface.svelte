<script lang="ts">
  /** Common starting surface for every Start — staged exercise
   * (Surya: rail = stage tabs, countdown shown), single exercise,
   * and movie/track. Evolved from the Surya three-zone layout: App
   * owns the state and per-kind controls (snippets); this shell owns
   * the layout plus the shared display — countdown (staged),
   * today progress, and the primary action. */
  import type { Snippet } from 'svelte';

  let {
    rail = undefined,
    preview,
    side = undefined,
    eyebrow = undefined,
    title = undefined,
    progressLabel,
    progressPct,
    showCountdown = false,
    hideProgress = false,
    countdown = null,
    countdownLabel = undefined,
    primaryLabel = null,
    onPrimary = undefined,
    hint = undefined
  }: {
    /** Staged-only left rail (stage tabs). */
    rail?: Snippet;
    /** Main visual: animation/poster + any pose header. */
    preview: Snippet;
    /** Per-kind controls above the shared progress/primary block. */
    side?: Snippet;
    eyebrow?: string;
    title?: string;
    progressLabel: string;
    progressPct: number;
    showCountdown?: boolean;
    /** Hide the side-panel progress block (caller renders progress elsewhere, e.g. FitTest rail). */
    hideProgress?: boolean;
    countdown?: number | null;
    countdownLabel?: string;
    /** Null hides the primary button (e.g. locked track). */
    primaryLabel?: string | null;
    onPrimary?: () => void;
    hint?: string;
  } = $props();
</script>

<div class={`start-surface divide-x${rail ? ' has-rail' : ''}`}>
  {#if rail}
    <aside class="start-rail">{@render rail()}</aside>
  {/if}
  <div class="start-main">{@render preview()}</div>
  <aside class="start-side">
    {#if showCountdown}
      <div class="tag">{eyebrow ?? 'Session'}</div>
      <div class="start-count" aria-live="polite">{countdown ?? 10}</div>
      <div class="sub" style="text-align:center">{countdownLabel ?? 'Ready · Set · Go'}</div>
    {:else if eyebrow}
      <div class="tag">{eyebrow}</div>
    {/if}
    {#if title}<h3>{title}</h3>{/if}
    {#if side}{@render side()}{/if}
    {#if !hideProgress}
      <div class="start-progress">
        <div class="sub">{progressLabel}</div>
        <span class="coin-stack" aria-hidden="true">{#each Array(10) as _, i}<span class="coin {i < Math.round(Math.min(100, Math.max(0, progressPct)) / 10) ? 'on' : ''}"></span>{/each}</span>
      </div>
    {/if}
    {#if primaryLabel}
      <button class="btn btn-wide" onclick={onPrimary}>{primaryLabel}</button>
    {/if}
    {#if hint}<div class="sub" style="text-align:center;margin-top:8px">{hint}</div>{/if}
  </aside>
</div>
