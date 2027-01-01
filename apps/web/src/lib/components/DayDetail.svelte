<script lang="ts">
  /** Combined day plan as one continuous card grid — no group
   * headings; each card carries its program as a small footer
   * label. Used by Today (/), Week (/week) and Month (/month) so
   * all three behave identically. The Fit Test card (Today only)
   * is passed in as fitCard and renders first, using the same
   * PlanCard component as every other card. When nothing is
   * planned (before plan start) Daily 108 cards are offered as
   * suggestions, unless a Fit Test is due for the selected day —
   * then the check-in card alone shows. Actions are callbacks
   * into App, which owns session state. */
  import type { Snippet } from 'svelte';
  import { formatDay } from '$lib/dates';
  import { formatDuration } from '$lib/logic';
  import type { BlockTrackSummary, DayPlanSummary } from '$lib/planviews';
  import { trackDisplayTitle, trackDurationLabel, trackDurationMinutes } from '$lib/seed';
  import { programTile } from '$lib/tiles';
  import PlanCard from '$lib/components/PlanCard.svelte';

  export interface ExerciseMeta {
    variant: string;
    modeLabel: string;
    /** Static chibi tile art (src/lib/tiles.ts) — never emoji. */
    artSrc: string;
    /** CSS tint triplet name, e.g. 'c-warm'. */
    artTint: string;
  }

  let {
    summary,
    exerciseMeta,
    foundationName = 'Daily 108',
    blockName = 'Les Mills Combat',
    blockPoster = undefined,
    fitDue = false,
    fitCard = undefined,
    onExercise,
    onTrack
  }: {
    summary: DayPlanSummary;
    exerciseMeta: Record<string, ExerciseMeta>;
    foundationName?: string;
    blockName?: string;
    /** Program poster for video cards (video covers layer in later). */
    blockPoster?: string;
    /** Fit Test due on the selected day (suppresses suggestions). */
    fitDue?: boolean;
    /** Fit Test card (Today only), first in the grid. */
    fitCard?: Snippet;
    onExercise: (index: number) => void;
    onTrack: (track: BlockTrackSummary, action: 'start' | 'resume' | 'restart' | 'complete') => void;
  } = $props();

  const nothingPlanned = $derived(!summary.foundationIncluded && summary.block.tracks.length === 0);
  const showSuggestions = $derived(nothingPlanned && !fitDue);
  const poster = $derived(blockPoster ?? programTile('lesmills-combat-hybrid').staticSrc);
  const durMinByTrack = $derived(new Map(summary.block.tracks.map((t) => [t.track.id, trackDurationMinutes(t.track)])));
</script>

<section class="day-detail" aria-label="Plan for {formatDay(summary.date)}">
  <div class="plan-cards">
    {#if fitCard}{@render fitCard()}{/if}
    {#if summary.foundationIncluded}
      {#each summary.foundation.exercises as ex, i (ex.id)}
        <PlanCard
          kind="exercise"
          title={ex.name}
          subtitle={`${exerciseMeta[ex.id]?.variant ?? ''} · ${exerciseMeta[ex.id]?.modeLabel ?? ''}`}
          artSrc={exerciseMeta[ex.id]?.artSrc}
          artTint={exerciseMeta[ex.id]?.artTint}
          mediaLabel="Exercise"
          groupLabel={foundationName}
          status={ex.done ? 'done' : ex.reps > 0 ? 'partial' : 'scheduled'}
          countLabel={`${ex.reps}/${ex.target}`}
          progressPct={Math.min(100, ex.percent)}
          ariaLabel="{ex.name}, {ex.reps} of {ex.target}{ex.done ? ', done' : ''} — open setup"
          onOpen={() => onExercise(i)}
        />
      {/each}
    {/if}

    {#if summary.blockIncluded}
      {#if !summary.block.scheduleDay}
        <p class="sub plan-note-wide">No block workout scheduled this day — foundation still counts.</p>
      {:else if summary.block.isRest}
        <p class="sub plan-note-wide">☾ Rest day{summary.block.isFiller ? ' (filler)' : ''} — rest is training too. Foundation still counts if you want it.</p>
      {:else}
        {#each summary.block.tracks as ts, ti (ts.track.id)}
          <PlanCard
            kind="video"
            title={trackDisplayTitle(ts.track)}
            subtitle={trackDurationLabel(ts.track)}
            artSrc={poster}
            mediaLabel="Video"
            groupLabel={blockName}
            filler={summary.block.isFiller}
            status={ts.status === 'done' ? 'done' : ts.status === 'partial' ? 'partial' : ts.locked ? 'locked' : 'scheduled'}
            countLabel={ts.status === 'done' ? (durMinByTrack.get(ts.track.id) !== undefined ? `${durMinByTrack.get(ts.track.id)}/${durMinByTrack.get(ts.track.id)} min` : 'Done') : ts.status === 'partial' ? (durMinByTrack.get(ts.track.id) !== undefined && ts.partialSession?.videoPositionSec !== undefined ? `◐ ${Math.floor(ts.partialSession.videoPositionSec / 60)}/${durMinByTrack.get(ts.track.id)} min` : ts.partialSession?.completionPct !== undefined ? `◐ ${ts.partialSession.completionPct}%` : undefined) : undefined}
            progressPct={ts.status === 'done' ? 100 : ts.partialSession?.completionPct}
            statusNote={ts.locked ? `Up next after track ${ti}` : ts.status === 'partial' && ts.partialSession?.videoPositionSec !== undefined ? `at ${formatDuration(ts.partialSession.videoPositionSec)}` : undefined}
            ariaLabel="{trackDisplayTitle(ts.track)}, {ts.status === 'done' ? 'done' : ts.status === 'partial' ? 'partially watched' : ts.locked ? 'locked' : 'scheduled'} — open track"
            onOpen={ts.locked ? undefined : () => onTrack(ts, ts.status === 'partial' ? 'resume' : 'start')}
          />
        {/each}
      {/if}
    {/if}

    {#if showSuggestions}
      {#each summary.foundation.exercises as ex, i (ex.id)}
        <PlanCard
          kind="exercise"
          title={ex.name}
          subtitle={`${exerciseMeta[ex.id]?.variant ?? ''} · ${exerciseMeta[ex.id]?.modeLabel ?? ''}`}
          artSrc={exerciseMeta[ex.id]?.artSrc}
          artTint={exerciseMeta[ex.id]?.artTint}
          mediaLabel="Exercise"
          groupLabel={foundationName}
          status={ex.done ? 'done' : ex.reps > 0 ? 'partial' : 'scheduled'}
          countLabel={`${ex.reps}/${ex.target}`}
          progressPct={Math.min(100, ex.percent)}
          ariaLabel="{ex.name}, {ex.reps} of {ex.target}{ex.done ? ', done' : ''} — open setup"
          onOpen={() => onExercise(i)}
        />
      {/each}
    {/if}
  </div>
</section>
