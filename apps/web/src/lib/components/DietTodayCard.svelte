<script lang="ts">
  /** Compact OMAD card for Today: fasting/window status, today's
   * rotation template, one-tap meal log. Full planner lives at /diet. */
  import { onDestroy } from 'svelte';
  import { db } from '$lib/db';
  import {
    adherenceLabel, autoAdherenceForTemplate, fastingStatus, formatCountdown,
    isFlexTemplate, templateForDate, templateProteinG,
    type DietAdherence, type DietLog, type DietSettings, type MealTemplate
  } from '$lib/diet';
  import { activeUserId, newId } from '$lib/types';

  let {
    today,
    selectedDate,
    settings,
    templates,
    logs,
    onChange
  }: {
    today: string;
    selectedDate: string;
    settings: DietSettings;
    templates: MealTemplate[];
    logs: DietLog[];
    onChange: (settings: DietSettings, templates: MealTemplate[], logs: DietLog[]) => void;
  } = $props();

  let now = $state(new Date());
  const tick = setInterval(() => (now = new Date()), 30_000);
  onDestroy(() => clearInterval(tick));

  const status = $derived(fastingStatus(settings, now));
  const template = $derived(templateForDate(settings, templates, selectedDate));
  const log = $derived(logs.find((l) => l.day === selectedDate) ?? null);
  let msg = $state('');

  async function logMeal(adherence: DietAdherence) {
    const nowMs = Date.now();
    const record: DietLog = {
      id: log?.id ?? newId(),
      userId: activeUserId(),
      createdAt: log?.createdAt ?? nowMs,
      updatedAt: nowMs,
      day: selectedDate,
      templateId: template?.id,
      adherence,
      note: log?.note,
      hasPhoto: log?.hasPhoto
    };
    await db.put('dietLogs', record);
    msg = adherence === 'kept' ? 'OMAD kept 🎉' : adherence === 'window' ? 'Logged in window ✓' : adherence === 'flex' ? 'Flex logged — planned treats count too 🎉' : 'Logged — fresh window tomorrow.';
    onChange(settings, templates, [record, ...logs.filter((l) => l.id !== record.id)]
      .sort((a, b) => b.day.localeCompare(a.day)));
  }
</script>

<div class="card state-{status.phase === 'eating' ? 'done' : 'scheduled'}">
  <div class="row" style="flex-wrap:wrap">
    <div>
      <div class="tag">Diet · OMAD {selectedDate === today ? '' : `· ${selectedDate}`}</div>
      <h3>
        {#if template}{template.emoji} {template.code} · {template.name}{:else}One meal today{/if}
      </h3>
      <div class="sub">
        {#if selectedDate === today}
          {status.phase === 'eating'
            ? `🍽️ Eating window open — closes in ${formatCountdown(status.minutesLeft)}`
            : `🌙 Fasting ${status.elapsedHours.toFixed(1)}h — window opens in ${formatCountdown(status.minutesLeft)}`}
          ·
        {/if}
        {#if template}~{templateProteinG(template, settings)}g protein · {template.plate}{/if}
      </div>
      {#if log}
        <div class="sub">Logged: {adherenceLabel(log.adherence)}{log.note ? ` · “${log.note}”` : ''}</div>
      {/if}
      {#if msg}<div class="sub" role="status">{msg}</div>{/if}
    </div>
    <a class="btn2 diet-open" href="/diet">Planner ›</a>
  </div>
  <div class="row" style="flex-wrap:wrap;margin-top:10px">
    <button class="btn" onclick={() => logMeal(autoAdherenceForTemplate(template) ?? 'kept')}>{isFlexTemplate(template) ? '🎉 Feast done · flex' : '✓ Meal done · OMAD kept'}</button>
    <button class="btn2" onclick={() => logMeal('window')}>In window</button>
    {#if !isFlexTemplate(template)}<button class="btn2" onclick={() => logMeal('flex')}>🎉 Flex</button>{/if}
    <button class="btn2" onclick={() => logMeal('off-plan')}>Off-plan</button>
  </div>
</div>
