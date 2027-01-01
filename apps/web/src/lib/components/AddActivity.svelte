<script lang="ts">
  /** Manual activity entry (e.g. Saturday badminton tracked on a
   * watch): name, date, start/end or duration, intensity, notes.
   * Saves through the callback as a kind:'activity' session. */
  import type { ManualActivityInput } from '$lib/types';

  const LEVELS = ['Easy', 'Moderate', 'Hard'] as const;
  let {
    initialDay,
    onSave,
    onCancel
  }: {
    initialDay: string;
    onSave: (i: ManualActivityInput) => void;
    onCancel: () => void;
  } = $props();

  let title = $state('');
  // svelte-ignore state_referenced_locally -- one-time seed from the selected day
  let day = $state(initialDay);
  let startTime = $state('08:00');
  let endTime = $state('');
  let durationStr = $state('');
  let intensity = $state<(typeof LEVELS)[number]>('Moderate');
  let notes = $state('');
  let error = $state('');

  function save() {
    if (!title.trim()) {
      error = 'Name the activity';
      return;
    }
    const dur = String(durationStr ?? '').trim() ? Number(durationStr) : null;
    if (!endTime && (dur == null || !(dur > 0))) {
      error = 'Add an end time or a duration';
      return;
    }
    if (endTime && endTime <= startTime) {
      error = 'End must be after start';
      return;
    }
    error = '';
    onSave({ title: title.trim(), day, startTime, endTime: endTime || null, durationMin: dur, intensity, notes: notes.trim() });
  }
</script>

<div class="add-activity">
  <div class="tag">Manual activity</div>
  <label class="field"><span>Activity</span>
    <input type="text" placeholder="e.g. Badminton" aria-label="Activity name" bind:value={title} />
  </label>
  <div class="row" style="flex-wrap:wrap">
    <label class="field"><span>Date</span><input type="date" aria-label="Date" bind:value={day} /></label>
    <label class="field"><span>Start</span><input type="time" aria-label="Start time" bind:value={startTime} /></label>
    <label class="field"><span>End</span><input type="time" aria-label="End time" bind:value={endTime} /></label>
    <label class="field"><span>Duration (min)</span><input type="number" inputmode="numeric" min="1" aria-label="Duration (minutes)" bind:value={durationStr} placeholder="if no end" /></label>
  </div>
  <div class="field"><span>Intensity</span>
    <div class="seg" role="group" aria-label="Intensity">
      {#each LEVELS as level (level)}
        <button class={intensity === level ? 'on' : ''} aria-pressed={intensity === level} onclick={() => (intensity = level)}>{level}</button>
      {/each}
    </div>
  </div>
  <label class="field"><span>Notes</span>
    <input type="text" bind:value={notes} placeholder="Optional — courts, partner, watch workout…" />
  </label>
  {#if error}<div class="onboard-err">{error}</div>{/if}
  <div class="row" style="margin-top:10px">
    <button class="btn" onclick={save}>Save activity</button>
    <button class="btn2" onclick={onCancel}>Cancel</button>
  </div>
</div>
