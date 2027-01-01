<script lang="ts">
  /** Diet planner — OMAD-first. Eating window + fasting countdown,
   * a simple A/B/C/D meal-template rotation with editable variations,
   * today's log (adherence + note + device-local photo), protein
   * target, and a shopping list generated from the week's templates.
   * App owns the records; persists via db, reports up via onChange. */
  import { onDestroy, untrack } from 'svelte';
import ConfettiBold from '~icons/solar/confetti-bold';
import CameraBold from '~icons/solar/camera-bold';
import StarBold from '~icons/solar/star-bold';
import CloseBold from '~icons/solar/close-bold';
import CheckBold from '~icons/solar/check-bold';
  import { db, deleteDietPhoto, loadDietPhoto, saveDietPhoto } from '$lib/db';
  import { formatDay } from '$lib/dates';
  import {
    adherenceLabel, autoAdherenceForTemplate, DIET_CAUTION, dietAdherence,
    fastingStatus, formatCountdown, groceryList, isFlexTemplate, proteinTargetG,
    templateForDate, templateProteinG,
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
  const todayTemplate = $derived(templateForDate(settings, templates, selectedDate));
  const todayLog = $derived(logs.find((l) => l.day === selectedDate) ?? null);
  const adherence = $derived(dietAdherence(logs, today, 7));
  const groceries = $derived(groceryList(settings, templates));
  const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  let logNote = $state('');
  let logMsg = $state('');
  let photoUrl = $state<string | null>(null);
  let photoInput: HTMLInputElement | undefined = $state();
  let checkedGroceries = $state<string[]>([]);
  let newStaple = $state('');
  let editingTemplate = $state<string | null>(null);
  let editDraft = $state({ name: '', description: '', plate: '', proteinG: '', variations: '', staples: '' });
  let newVariation = $state<Record<string, string>>({});

  // Reload note/photo when the selected day's log changes. photoUrl is
  // read/written untracked so setting it doesn't retrigger this effect.
  $effect(() => {
    const log = todayLog;
    logNote = log?.note ?? '';
    untrack(() => {
      if (photoUrl) { URL.revokeObjectURL(photoUrl); photoUrl = null; }
    });
    if (log?.id && log.hasPhoto) {
      const logId = log.id;
      loadDietPhoto(logId).then((blob) => {
        if (blob) photoUrl = URL.createObjectURL(blob);
      }).catch(() => {});
    }
  });

  async function persistSettings(patch: Partial<DietSettings>) {
    const next = { ...settings, ...patch, updatedAt: Date.now() };
    await db.put('dietSettings', next);
    onChange(next, templates, logs);
  }
  async function persistTemplate(template: MealTemplate) {
    const next = templates.map((t) => (t.id === template.id ? template : t))
      .sort((a, b) => a.sortOrder - b.sortOrder);
    await db.put('mealTemplates', template);
    onChange(settings, next, logs);
  }

  async function logMeal(adherenceValue: DietAdherence) {
    const nowMs = Date.now();
    const record: DietLog = {
      id: todayLog?.id ?? newId(),
      userId: activeUserId(),
      createdAt: todayLog?.createdAt ?? nowMs,
      updatedAt: nowMs,
      day: selectedDate,
      templateId: todayTemplate?.id,
      adherence: adherenceValue,
      note: logNote.trim() || undefined,
      hasPhoto: todayLog?.hasPhoto
    };
    await db.put('dietLogs', record);
    const next = [record, ...logs.filter((l) => l.id !== record.id)]
      .sort((a, b) => b.day.localeCompare(a.day));
    logMsg = adherenceValue === 'kept'
      ? 'OMAD kept — one good meal, done.'
      : adherenceValue === 'window'
        ? 'Logged inside the window. That counts.'
        : adherenceValue === 'flex'
          ? 'Flex logged — planned treats count too.'
          : 'Logged, no drama. Tomorrow is a fresh window.';
    onChange(settings, templates, next);
  }

  async function onPhotoFile(e: Event) {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (!todayLog) {
      logMsg = 'Log the meal first, then add its photo.';
      return;
    }
    await saveDietPhoto(todayLog.id, file);
    const record = { ...todayLog, hasPhoto: true, updatedAt: Date.now() };
    await db.put('dietLogs', record);
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    photoUrl = URL.createObjectURL(file);
    onChange(settings, templates, logs.map((l) => (l.id === record.id ? record : l)));
    logMsg = 'Photo saved on this device only — never exported or uploaded.';
  }

  async function removePhoto() {
    if (!todayLog) return;
    await deleteDietPhoto(todayLog.id);
    const record = { ...todayLog, hasPhoto: false, updatedAt: Date.now() };
    await db.put('dietLogs', record);
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    photoUrl = null;
    onChange(settings, templates, logs.map((l) => (l.id === record.id ? record : l)));
  }

  function beginEditTemplate(t: MealTemplate) {
    editingTemplate = t.id;
    editDraft = {
      name: t.name,
      description: t.description,
      plate: t.plate,
      proteinG: t.proteinG ? String(t.proteinG) : '',
      variations: t.variations.join('\n'),
      staples: t.staples.join('\n')
    };
  }
  async function saveTemplate(t: MealTemplate) {
    await persistTemplate({
      ...t,
      name: editDraft.name.trim() || t.name,
      description: editDraft.description.trim(),
      plate: editDraft.plate.trim(),
      proteinG: Math.max(0, Number(editDraft.proteinG) || 0),
      variations: editDraft.variations.split('\n').map((x) => x.trim()).filter(Boolean),
      staples: editDraft.staples.split('\n').map((x) => x.trim()).filter(Boolean),
      updatedAt: Date.now()
    });
    editingTemplate = null;
  }
  async function addVariation(t: MealTemplate) {
    const v = newVariation[t.id]?.trim();
    if (!v) return;
    newVariation = { ...newVariation, [t.id]: '' };
    await persistTemplate({ ...t, variations: [...t.variations, v], updatedAt: Date.now() });
  }
  async function addTemplate() {
    const code = String.fromCharCode(65 + templates.length);
    const template: MealTemplate = {
      id: newId(), userId: activeUserId(), createdAt: Date.now(), updatedAt: Date.now(),
      code, name: 'New meal', emoji: '🍽️', description: '', plate: '',
      proteinG: 0, variations: [], staples: [], sortOrder: templates.length
    };
    await db.put('mealTemplates', template);
    onChange(settings, [...templates, template], logs);
    beginEditTemplate(template);
  }

  function windowLabel(): string {
    const end = new Date();
    const [h, m] = settings.windowStart.split(':').map(Number);
    end.setHours(h || 0, m || 0, 0, 0);
    const endDate = new Date(end.getTime() + settings.windowHours * 3600_000);
    const fmt = (d: Date) => d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    return `${fmt(end)} – ${fmt(endDate)}`;
  }
</script>

<div class="section-head">
  <div class="eyebrow">OMAD · one meal, done well</div>
  <h1>Diet <em>planner</em></h1>
  <div class="sub">
    One eating window, a simple rotation of meal templates, and home cooking enjoyed
    properly — once a day, not grazed all day.
  </div>
</div>

<div class="card state-{status.phase === 'eating' ? 'done' : 'scheduled'}">
  <div class="row" style="flex-wrap:wrap">
    <div>
      <div class="tag">{status.phase === 'eating' ? 'Eating window open' : 'Fasting'}</div>
      <h3>
        {#if status.phase === 'eating'}
          Window closes in {formatCountdown(status.minutesLeft)}
        {:else}
          {status.elapsedHours.toFixed(1)}h fasted · window opens in {formatCountdown(status.minutesLeft)}
        {/if}
      </h3>
      <div class="sub">Daily window {windowLabel()} · protein target ~{proteinTargetG(settings)}g in the meal</div>
    </div>
    <div class="fit-timer" aria-live="polite">{formatCountdown(status.minutesLeft)}</div>
  </div>
  <div class="diet-settings-row">
    <label>Window starts
      <input type="time" value={settings.windowStart}
        onchange={(e) => persistSettings({ windowStart: (e.target as HTMLInputElement).value || '18:00' })} />
    </label>
    <label>Length (hours)
      <input type="number" min="0.5" max="8" step="0.5" value={settings.windowHours}
        onchange={(e) => persistSettings({ windowHours: Math.max(0.5, Math.min(8, Number((e.target as HTMLInputElement).value) || 2)) })} />
    </label>
    <label>Bodyweight (kg, for protein)
      <input type="number" inputmode="decimal" min="0" step="0.5" value={settings.bodyweightKg ?? ''}
        placeholder="optional"
        onchange={(e) => persistSettings({ bodyweightKg: Number((e.target as HTMLInputElement).value) || undefined })} />
    </label>
    <label>Protein g/kg
      <input type="number" inputmode="decimal" min="0.5" max="3" step="0.1" value={settings.proteinPerKg}
        onchange={(e) => persistSettings({ proteinPerKg: Number((e.target as HTMLInputElement).value) || 1.6 })} />
    </label>
    <label>Protein target override (g)
      <input type="number" inputmode="numeric" min="0" step="5" value={settings.proteinTargetG ?? ''}
        placeholder="auto"
        onchange={(e) => persistSettings({ proteinTargetG: Number((e.target as HTMLInputElement).value) || undefined })} />
    </label>
  </div>
</div>

<div class="card">
  <div class="tag">{formatDay(selectedDate)}{selectedDate === today ? ' · today' : ''}</div>
  {#if todayTemplate}
    <h3>{todayTemplate.emoji} {todayTemplate.code} · {todayTemplate.name}</h3>
    <div class="sub">{todayTemplate.description}</div>
    <div class="sub"><b>Plate:</b> {todayTemplate.plate} · <b>Protein:</b> ~{templateProteinG(todayTemplate, settings)}g</div>
    {#if todayTemplate.variations.length}
      <div class="lib-tags" style="margin-top:8px">
        {#each todayTemplate.variations as v (v)}<span class="chip">{v}</span>{/each}
      </div>
    {/if}
  {/if}
  <label class="fit-field">Meal note
    <input type="text" bind:value={logNote} placeholder="What did you eat? How did it feel?" />
  </label>
  {#if photoUrl}
    <img class="diet-photo" src={photoUrl} alt="Your meal, stored only on this device" />
  {/if}
  <div class="row" style="flex-wrap:wrap;margin-top:10px">
    <button class="btn" onclick={() => logMeal(autoAdherenceForTemplate(todayTemplate) ?? 'kept')}>{#if isFlexTemplate(todayTemplate)}<ConfettiBold class="app-icon" width="1em" height="1em" aria-hidden="true" /> Feast done · flex{:else}<CheckBold class="app-icon" width="1em" height="1em" aria-hidden="true" /> OMAD kept{/if}</button>
    <button class="btn2" onclick={() => logMeal('window')}>Ate in window</button>
    {#if !isFlexTemplate(todayTemplate)}<button class="btn2" onclick={() => logMeal('flex')}><ConfettiBold class="app-icon" width="1em" height="1em" aria-hidden="true" /> Flex</button>{/if}
    <button class="btn2" onclick={() => logMeal('off-plan')}>Off-plan</button>
    <button class="btn2" onclick={() => photoInput?.click()}><CameraBold class="app-icon" width="1em" height="1em" aria-hidden="true" /> Meal photo</button>
    {#if photoUrl}<button class="btn2 btn-danger" onclick={removePhoto}>Remove photo</button>{/if}
  </div>
  <input type="file" accept="image/*" bind:this={photoInput} onchange={onPhotoFile} style="display:none" aria-label="Choose a meal photo" />
  {#if todayLog}
    <div class="sub" style="margin-top:8px">
      Logged: {adherenceLabel(todayLog.adherence)}
      {todayLog.note ? ` · “${todayLog.note}”` : ''}
    </div>
  {/if}
  {#if logMsg}<div class="sub" role="status" style="margin-top:6px">{logMsg}</div>{/if}
  <div class="sub" style="margin-top:8px">
    Last 7 days: {adherence.loggedDays} logged · {adherence.kept} OMAD kept ·
    {adherence.window} in window · {adherence.flex} flex · {adherence.offPlan} off-plan
    {#if adherence.loggedDays}· {adherence.onTrackPercent}% on track{/if}
  </div>
</div>

<div class="card">
  <div class="tag">Weekly rotation</div>
  <h3>Simple on <em>purpose</em></h3>
  <div class="sub">Assign a template per day. Fewer decisions, better adherence.</div>
  <div class="diet-rotation">
    {#each DAYS as day, i (day)}
      <label>{day}
        <select value={settings.rotation[i]}
          onchange={(e) => {
            const rotation = [...settings.rotation];
            rotation[i] = (e.target as HTMLSelectElement).value;
            persistSettings({ rotation });
          }} aria-label="Meal template for {day}">
          {#each templates as t (t.id)}<option value={t.id}>{t.code} · {t.name}</option>{/each}
        </select>
      </label>
    {/each}
  </div>
</div>

<div class="card">
  <div class="row">
    <div>
      <div class="tag">Meal templates</div>
      <h3>3–4 meals, <em>variations</em> for joy</h3>
    </div>
    <button class="btn2" onclick={addTemplate}>+ Template</button>
  </div>
  {#each templates as t (t.id)}
    <div class="diet-template">
      <div class="row" style="flex-wrap:wrap">
        <b>{t.emoji} {t.code} · {t.name}</b>
        <span class="sub">~{templateProteinG(t, settings)}g protein</span>
        <button class="btn2" onclick={() => (editingTemplate === t.id ? (editingTemplate = null) : beginEditTemplate(t))}>
          {editingTemplate === t.id ? 'Cancel' : 'Edit'}
        </button>
      </div>
      <div class="sub">{t.description}</div>
      <div class="sub"><b>Plate:</b> {t.plate}</div>
      {#if t.variations.length}
        <div class="lib-tags" style="margin-top:6px">
          {#each t.variations as v (v)}<span class="chip">{v}</span>{/each}
        </div>
      {/if}
      <div class="row" style="margin-top:8px;flex-wrap:wrap">
        <input type="text" placeholder="Add a variation…" bind:value={newVariation[t.id]}
          aria-label="Add variation to {t.name}" style="flex:1;min-width:160px" />
        <button class="btn2" onclick={() => addVariation(t)}>Add variation</button>
      </div>
      {#if editingTemplate === t.id}
        <label class="fit-field">Name<input type="text" bind:value={editDraft.name} /></label>
        <label class="fit-field">Description<input type="text" bind:value={editDraft.description} /></label>
        <label class="fit-field">Plate composition<input type="text" bind:value={editDraft.plate} /></label>
        <label class="fit-field">Protein target (g, blank = auto)
          <input type="number" inputmode="numeric" min="0" bind:value={editDraft.proteinG} />
        </label>
        <label class="fit-field">Variations (one per line)
          <textarea rows="4" bind:value={editDraft.variations}></textarea>
        </label>
        <label class="fit-field">Staples for shopping list (one per line)
          <textarea rows="4" bind:value={editDraft.staples}></textarea>
        </label>
        <button class="btn" onclick={() => saveTemplate(t)}>Save template</button>
      {/if}
    </div>
  {/each}
</div>

<div class="card">
  <div class="tag">Shopping list · from this week’s rotation</div>
  <h3>Staples</h3>
  {#if groceries.length === 0}
    <div class="sub">Add staples to your templates and the list builds itself.</div>
  {/if}
  {#each groceries as g (g.item)}
    <label class="diet-grocery">
      <input type="checkbox"
        checked={checkedGroceries.includes(g.item)}
        onchange={(e) => {
          checkedGroceries = (e.target as HTMLInputElement).checked
            ? [...checkedGroceries, g.item]
            : checkedGroceries.filter((x) => x !== g.item);
        }} />
      <span class={checkedGroceries.includes(g.item) ? 'diet-grocery-done' : ''}>{g.item}</span>
      <span class="sub">×{g.days} day{g.days === 1 ? '' : 's'} · {g.fromTemplates.join(' ')}</span>
    </label>
  {/each}
  <div class="row" style="margin-top:10px;flex-wrap:wrap">
    <input type="text" placeholder="Always-on staple (coffee, electrolytes…)" bind:value={newStaple}
      aria-label="Add always-on staple" style="flex:1;min-width:180px" />
    <button class="btn2" onclick={() => {
      const v = newStaple.trim();
      if (!v) return;
      newStaple = '';
      persistSettings({ extraStaples: [...settings.extraStaples, v] });
    }}>Add staple</button>
  </div>
  {#if settings.extraStaples.length}
    <div class="lib-tags" style="margin-top:8px">
      {#each settings.extraStaples as s (s)}
        <button class="chip" title="Remove {s}"
          onclick={() => persistSettings({ extraStaples: settings.extraStaples.filter((x) => x !== s) })}>
          <StarBold class="app-icon" width="1em" height="1em" aria-hidden="true" /> {s} <CloseBold class="app-icon" width="18" height="18" aria-hidden="true" />
        </button>
      {/each}
    </div>
  {/if}
</div>

<div class="card">
  <div class="tag">Fasting notes</div>
  <div class="sub">{DIET_CAUTION}</div>
</div>
