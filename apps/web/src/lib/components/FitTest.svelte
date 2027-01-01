<script lang="ts">
  /** Weekly Fit Test: guided ~15-minute check-in (scale body
   * composition + tape measurements + timed performance), trends with
   * sparklines, and the composite Fit Score vs your first check-in.
   * App owns the records; this component persists via db and reports
   * changes up through onChange. */
  import { onDestroy } from 'svelte';
  import { db } from '$lib/db';
  import { exerciseTile } from '$lib/tiles';
  import { assetUrl } from '$lib/assets';
import PlayBold from '~icons/solar/play-bold';
import CheckBold from '~icons/solar/check-bold';
import AlarmBold from '~icons/solar/alarm-bold';
import AltArrowLeftBold from '~icons/solar/alt-arrow-left-bold';
import AltArrowRightBold from '~icons/solar/alt-arrow-right-bold';
import AltArrowUpBold from '~icons/solar/alt-arrow-up-bold';
import AltArrowDownBold from '~icons/solar/alt-arrow-down-bold';
import FireBold from '~icons/solar/fire-bold';
  import StartSurface from '$lib/components/StartSurface.svelte';
  import { formatDay } from '$lib/dates';
  import {
    baselineCheckIn, FIT_METRIC_BY_KEY, FIT_METRICS, fitDueInfo, fitScore, formatFitValue, metricInstructions, metricTrend,
    sparklinePoints, type FitCheckIn, type FitMetric, type FitMetricKey, type FitSettings, type FitSex, type FitTiming
  } from '$lib/fittest';
  import { activeUserId, newId } from '$lib/types';
  import { supabaseEnabled } from '$lib/supabase';

  let {
    today,
    selectedDate,
    checkIns,
    settings,
    sexBase,
    onChange,
    onSyncNow
  }: {
    today: string;
    selectedDate: string;
    checkIns: FitCheckIn[];
    settings: FitSettings;
    /** Chosen chibi base — drives sex-aware measurement guidance. */
    sexBase: 'lin' | 'shao';
    onChange: (checkIns: FitCheckIn[], settings: FitSettings, saved?: FitCheckIn) => void;
    /** Attempt an immediate remote sync (with retries); resolves the outcome. */
    onSyncNow?: () => Promise<boolean>;
  } = $props();

  const due = $derived(fitDueInfo(checkIns, today, settings.dueWeekday));
  const score = $derived(fitScore(checkIns));
  const latest = $derived(checkIns[checkIns.length - 1] ?? null);
  const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  // Guided flow: intro → scale → tape → each performance test → review.
  const perfMetrics = FIT_METRICS.filter((m) => m.category === 'performance');
  // (totalSteps derives from stages below)
  // Staged surface stages (Surya-like rail): Scale, Tape, each
  // performance test, Review. The first-ever check-in is the
  // baseline capability these stages retest every week.
  const sex = $derived<FitSex>(sexBase === 'lin' ? 'female' : 'male');
  // One stage per measure (Surya-like): site image preview left,
  // single value entry right. Perf tests follow, then Review.
  const stages = [
    { label: 'Scale', keys: ['weightKg', 'bodyFatPct', 'muscleMassKg', 'visceralFat', 'waterPct'] as FitMetricKey[] },
    { label: 'Neck', keys: ['neckCm'] as FitMetricKey[] },
    { label: 'Chest', keys: ['chestCm'] as FitMetricKey[] },
    { label: 'Waist', keys: ['waistCm'] as FitMetricKey[] },
    { label: 'Hips', keys: ['hipCm'] as FitMetricKey[] },
    { label: 'Arm', keys: ['armCm', 'armRCm'] as FitMetricKey[] },
    { label: 'Thigh', keys: ['thighCm', 'thighRCm'] as FitMetricKey[] },
    ...perfMetrics.map((m) => ({ label: m.label, keys: [m.key] })),
    { label: 'Review', keys: [] as FitMetricKey[] }
  ];
  const totalSteps = stages.length;
  /** Per-site measurement chibi art (measure-<base>-<site>.webp). */
  const MEASURE_SITES: Partial<Record<FitMetricKey, string>> = {
    weightKg: 'scale', neckCm: 'neck', chestCm: 'chest', waistCm: 'waist', hipCm: 'hips',
    armCm: 'arm', armRCm: 'arm', thighCm: 'thigh', thighRCm: 'thigh'
  };
  function measureThumb(key: FitMetricKey): string | undefined {
    const site = MEASURE_SITES[key];
    return site ? assetUrl(`measure-${sexBase}-${site}.webp`) : undefined;
  }
  /** Exercise tile per performance metric (static art; sex base fallback). */
  const PERF_TILES: Partial<Record<FitMetricKey, string>> = {
    pushUps: 'push-ups', squats: 'squats', plankSec: 'abs', deadHangSec: 'pull-ups',
    crunches: 'abs', sitReachCm: 'surya-namaskar'
  };
  function perfArt(key: FitMetricKey): string {
    const id = PERF_TILES[key];
    return id ? exerciseTile(id).staticSrc : (sexBase === 'lin' ? assetUrl('lin.webp') : assetUrl('shao.webp'));
  }
  function stageFilled(i: number): boolean {
    if (i === stages.length - 1) return FIT_METRICS.some((m) => draftStr(m.key) !== '');
    return stages[i].keys.some((k) => draftStr(k) !== '');
  }
  const filledStages = $derived(stages.filter((_, i) => stageFilled(i)).length);
  const baseline = $derived(baselineCheckIn(checkIns));
  let step = $state(0); // 0..stages-1; -1 = post-save overview
  const stageHeadline = $derived(
    step === 0
      ? 'Step on the scale'
      : step < 7
        ? stages[step].label
        : step - 7 < perfMetrics.length
          ? perfMetrics[step - 7].label
          : 'Review'
  );
  const stageCue = $derived(
    step === 0
      ? 'Weight and body comp in one reading — bare feet, dry soles.'
      : step < 7
        ? metricInstructions(FIT_METRIC_BY_KEY.get(stages[step].keys[0])!, sex)
        : step - 7 < perfMetrics.length
          ? metricInstructions(perfMetrics[step - 7], sex)
          : 'Blank = skipped, no judgment.'
  );
  const stageKind = $derived(
    step === 0 ? 'scale' : step < 7 ? 'tape' : step - 7 < perfMetrics.length ? (perfMetrics[step - 7].optional ? 'optional' : 'test') : 'review'
  );
  // Hierarchical stages: Measure is one stage with 7 steps (Scale → tape
  // sites, cycled like Surya's stages); each perf test is its own stage.
  const groups = $derived([
    { label: 'Measure', start: 0, size: 7 },
    ...perfMetrics.map((m, i) => ({ label: m.label, start: 7 + i, size: 1 })),
    { label: 'Review', start: totalSteps - 1, size: 1 }
  ]);
  const activeGroup = $derived(groups.findIndex((g) => step >= g.start && step < g.start + g.size));
  const measureFilled = $derived(stages.slice(0, 7).filter((_, i) => stageFilled(i)).length);
  const headerNum = $derived(
    step < 7 ? { n: step + 1, total: 7 } : step === totalSteps - 1 ? { n: groups.length, total: groups.length } : null
  );
  function goToGroup(gi: number) {
    const g = groups[gi];
    if (step < g.start || step >= g.start + g.size) goStep(g.start);
  }
  function amrapTargetText(metric: FitMetric): string {
    let best: FitCheckIn | undefined;
    for (const c of checkIns) {
      if (c.values[metric.key] != null && (!best || c.day > best.day)) best = c;
    }
    return best ? `Last ${best.values[metric.key]} — beat it` : `Target ${metric.target}`;
  }
  let draftDay = $state(''); // set in begin() from selectedDate
  let draft = $state<Partial<Record<FitMetricKey, string>>>({});
  let draftVariants = $state<Partial<Record<FitMetricKey, string>>>({});
  let draftNotes = $state('');
  let draftTimings = $state<Partial<Record<FitMetricKey, FitTiming>>>({});
  let lastSavedAt = $state<number | null>(null);
  let storeProtected = $state(false);
  let draftIsBaseline = false;
  let draftCreatedAt = 0;
  let sameArm = $state(true);
  let sameThigh = $state(true);
  let weightUnit = $state<'kg' | 'lb'>('lb');
  let tapeUnit = $state<'cm' | 'in'>('in');
  let saveMsg = $state('');
  let editingId = $state<string | null>(null);

  // Per-test timer/counter.
  let timerSec = $state(0);
  let timerRunning = $state(false);
  let timerHandle: ReturnType<typeof setInterval> | null = null;
  let counter = $state(0);
  let timerKey: FitMetricKey | null = null;
  let timerMode: 'up' | 'down' | null = null;
  let timerStartedAt = 0;

  function stopTimer() {
    if (timerHandle) clearInterval(timerHandle);
    timerHandle = null;
    timerRunning = false;
  }
  onDestroy(stopTimer);

  function recordTiming(key: FitMetricKey | null) {
    if (key && timerStartedAt) draftTimings[key] = { startedAt: timerStartedAt, stoppedAt: Date.now() };
  }
  function startCountdown(sec: number, key?: FitMetricKey) {
    stopTimer();
    timerSec = sec;
    timerRunning = true;
    timerKey = key ?? null;
    timerMode = 'down';
    timerStartedAt = Date.now();
    timerHandle = setInterval(() => {
      timerSec = Math.max(0, timerSec - 1);
      if (timerSec === 0) {
        recordTiming(timerKey);
        timerKey = null;
        timerStartedAt = 0;
        stopTimer();
        void persistDraft();
      }
    }, 1000);
  }
  function startCountUp(key?: FitMetricKey) {
    stopTimer();
    timerSec = 0;
    timerRunning = true;
    timerKey = key ?? null;
    timerMode = 'up';
    timerStartedAt = Date.now();
    timerHandle = setInterval(() => (timerSec += 1), 1000);
  }
  function finishTimer() {
    if (timerKey && timerMode === 'up') draft[timerKey] = String(timerSec);
    recordTiming(timerKey);
    timerKey = null;
    timerMode = null;
    timerStartedAt = 0;
  }
  function stopCountUpInto(key: FitMetricKey) {
    draft[key] = String(timerSec);
    if (timerKey === key) recordTiming(key);
    timerKey = null;
    timerMode = null;
    timerStartedAt = 0;
    stopTimer();
    timerSec = 0;
    void persistDraft();
  }
  function stopAmrap(key: FitMetricKey) {
    if (timerKey === key) recordTiming(key);
    timerKey = null;
    timerMode = null;
    timerStartedAt = 0;
    stopTimer();
    timerSec = 0;
    void persistDraft();
  }

  function toDisplay(metric: FitMetric, canonical: number): string {
    if (metric.key === 'mileSec') {
      const s = Math.round(canonical);
      return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    }
    if (metric.key === 'weightKg' || metric.key === 'muscleMassKg') {
      return String(Math.round((weightUnit === 'lb' ? canonical * 2.20462 : canonical) * 10) / 10);
    }
    if (metric.unit === 'cm') {
      return String(Math.round((tapeUnit === 'in' ? canonical / 2.54 : canonical) * 10) / 10);
    }
    return String(canonical);
  }
  function fromDisplay(metric: FitMetric, raw: string): number | undefined {
    if (metric.key === 'mileSec') {
      const t = raw.trim();
      if (t.includes(':')) {
        const [m, s] = t.split(':').map(Number);
        return Number.isFinite(m) && Number.isFinite(s) ? m * 60 + s : undefined;
      }
      const plain = parseFloat(t);
      return Number.isFinite(plain) ? plain : undefined;
    }
    const n = parseFloat(raw);
    if (!Number.isFinite(n)) return undefined;
    if (metric.key === 'weightKg' || metric.key === 'muscleMassKg') {
      return Math.round((weightUnit === 'lb' ? n * 0.45359237 : n) * 100) / 100;
    }
    if (metric.unit === 'cm') {
      return Math.round((tapeUnit === 'in' ? n * 2.54 : n) * 10) / 10;
    }
    return n;
  }
  function displayUnit(metric: FitMetric): string {
    if (metric.key === 'weightKg' || metric.key === 'muscleMassKg') return weightUnit;
    if (metric.unit === 'cm') return tapeUnit;
    return metric.unit;
  }

  function begin(edit?: FitCheckIn, fresh = false) {
    // Resume today's in-progress check-in (written progressively by
    // persistDraft) so an interrupted round reloads where it left off.
    const todays = !edit && !fresh
      ? checkIns.filter((c) => c.day === today).sort((a, b) => b.createdAt - a.createdAt)[0]
      : undefined;
    editingId = edit?.id ?? todays?.id ?? null;
    draftIsBaseline = (edit ?? todays)?.baseline ?? checkIns.length === 0;
    draftCreatedAt = (edit ?? todays)?.createdAt ?? 0;
    draftDay = edit?.day ?? today;
    draft = {};
    draftTimings = { ...((edit ?? todays)?.timings ?? {}) };
    draftVariants = { ...(edit?.variants ?? {}) };
    draftNotes = edit?.notes ?? todays?.notes ?? '';
    const source = edit ?? todays ?? latest;
    if (source) {
      for (const metric of FIT_METRICS) {
        const v = source.values[metric.key];
        // Prefill measurements from last time (edit in place); leave
        // performance blank so each test is actually performed —
        // unless resuming today's own in-progress round.
        if (v !== undefined && (edit || todays || metric.category !== 'performance')) {
          draft[metric.key] = toDisplay(metric, v);
        }
      }
    }
    if (typeof navigator !== 'undefined' && navigator.storage) {
      void navigator.storage.persisted().then((v) => (storeProtected = v)).catch(() => {});
      void navigator.storage.persist().then((v) => { if (v) storeProtected = true; }).catch(() => {});
    }
    sameArm = !(source?.values.armRCm !== undefined && source.values.armRCm !== source.values.armCm);
    sameThigh = !(source?.values.thighRCm !== undefined && source.values.thighRCm !== source.values.thighCm);
    counter = 0;
    stopTimer();
    timerSec = 0;
    timerKey = null;
    timerMode = null;
    timerStartedAt = 0;
    saveMsg = '';
    step = 0;
  }

  function goStep(next: number) {
    if (timerRunning) finishTimer();
    stopTimer();
    timerSec = 0;
    counter = 0;
    void persistDraft();
    step = next;
  }

  // Number inputs bind numeric values at runtime (despite the string
  // draft typing), so read draft entries through this coercion.
  function draftStr(key: FitMetricKey): string {
    const v = draft[key];
    return v == null ? '' : String(v).trim();
  }

  function buildRecord(existing?: FitCheckIn): FitCheckIn | null {
    if (sameArm && draftStr('armCm')) draft.armRCm = draftStr('armCm');
    if (sameThigh && draftStr('thighCm')) draft.thighRCm = draftStr('thighCm');
    const values: FitCheckIn['values'] = {};
    const variants: NonNullable<FitCheckIn['variants']> = {};
    for (const metric of FIT_METRICS) {
      const raw = draftStr(metric.key);
      if (raw) {
        const v = fromDisplay(metric, raw);
        if (v !== undefined && (metric.min === undefined || v >= metric.min) && (metric.max === undefined || v <= metric.max)) {
          values[metric.key] = v;
        }
      }
      const variant = draftVariants[metric.key]?.trim();
      if (variant) variants[metric.key] = variant;
    }
    // Clone timings into plain objects: $state proxies are not
    // structured-cloneable into IndexedDB.
    const timingEntries = Object.entries(draftTimings)
      .filter(([, t]) => t)
      .map(([k, t]) => [k, { startedAt: t.startedAt, stoppedAt: t.stoppedAt }]);
    const hasTimings = timingEntries.length > 0;
    if (Object.keys(values).length === 0 && !hasTimings) return null;
    if (!draftCreatedAt) draftCreatedAt = Date.now();
    return {
      id: existing?.id ?? editingId ?? newId(),
      userId: activeUserId(),
      createdAt: existing?.createdAt ?? draftCreatedAt,
      updatedAt: Date.now(),
      day: draftDay,
      values,
      ...(hasTimings ? { timings: Object.fromEntries(timingEntries) as FitCheckIn['timings'] } : {}),
      variants: Object.keys(variants).length ? variants : undefined,
      notes: draftNotes.trim() || undefined,
      ...((existing?.baseline ?? draftIsBaseline) ? { baseline: true } : {})
    };
  }

  /** Write the draft check-in to IndexedDB right away (every entry,
   * timer stop and stage change) so an interrupted round survives
   * reload/close and resumes — final Save only finalizes. */
  async function persistDraft(final = false): Promise<FitCheckIn | null> {
    const existing = editingId ? checkIns.find((c) => c.id === editingId) : undefined;
    const record = buildRecord(existing);
    if (!record) return null;
    if (!editingId) editingId = record.id;
    await db.put('fitCheckIns', record);
    lastSavedAt = record.updatedAt;
    const next = [...checkIns.filter((c) => c.id !== record.id), record]
      .sort((a, b) => a.day.localeCompare(b.day) || a.createdAt - b.createdAt);
    onChange(next, settings, final ? record : undefined);
    return record;
  }

  async function save() {
    const record = await persistDraft(true);
    if (!record) {
      saveMsg = 'Enter at least one measurement or test result first.';
      return;
    }
    step = -1;
    if (!supabaseEnabled) {
      saveMsg = `Saved on this device for ${formatDay(record.day)} (local mode — no sync configured).`;
      return;
    }
    saveMsg = 'Saved on this device — syncing…';
    const ok = await onSyncNow?.().catch(() => false);
    saveMsg = ok
      ? `Saved and synced ✓ for ${formatDay(record.day)}`
      : `Saved on this device for ${formatDay(record.day)} — sync failed; will retry automatically.`;
  }

  async function removeCheckIn(id: string) {
    if (!confirm('Delete this fit-test check-in?')) return;
    await db.remove('fitCheckIns', id);
    onChange(checkIns.filter((c) => c.id !== id), settings);
  }

  async function setDueWeekday(day: number) {
    const next = { ...settings, dueWeekday: day, updatedAt: Date.now() };
    await db.put('fitSettings', next);
    onChange(checkIns, next);
  }

  const trendMetrics = $derived(
    FIT_METRICS.map((m) => ({ metric: m, trend: metricTrend(checkIns, m.key) }))
      .filter((x) => x.trend.points.length > 0)
  );

  // Standard start page: open directly on stage 1 (Scale), draft
  // prefilled from the latest check-in. Overview is post-save only.
  begin();
</script>

{#if step === -1}
  <div class="card state-{due.due ? 'partial' : 'done'}">
    <div class="row" style="flex-wrap:wrap">
      <div>
        <div class="tag">{#if due.due}<AlarmBold class="app-icon" width="1em" height="1em" aria-hidden="true" /> Check-in due{:else}<CheckBold class="app-icon" width="1em" height="1em" aria-hidden="true" /> Checked in this week{/if}</div>
        <h3>{checkIns.length === 0 ? 'Baseline day' : due.due ? 'Time for this week’s test' : 'All set until next week'}</h3>
        <div class="sub">
          {#if checkIns.length === 0}
            No check-ins yet — your first one becomes the baseline everything else is measured against. Stealth abs, meet data.
          {:else}
            Last check-in {due.lastCheckInDay ? formatDay(due.lastCheckInDay) : '—'} ·
            {due.due ? `due ${formatDay(due.dueDate)}` : `next due ${formatDay(due.dueDate)}`}
            {#if due.streak > 0} · <FireBold class="app-icon" width="1em" height="1em" aria-hidden="true" /> {due.streak}-week streak{/if}
          {/if}
        </div>
      </div>
      <button class="btn" onclick={() => begin(undefined, true)}>New check-in</button>
    </div>
    <div class="row" style="margin-top:12px;flex-wrap:wrap">
      <label class="sub">Due day
        <select value={settings.dueWeekday} onchange={(e) => setDueWeekday(Number((e.target as HTMLSelectElement).value))} aria-label="Fit test due weekday">
          {#each WEEKDAYS as name, i (name)}<option value={i}>{name}</option>{/each}
        </select>
      </label>
      <span class="sub">Skip any test that doesn’t fit your day — partial data still trends.</span>
    </div>
    {#if saveMsg}<div class="sub" role="status" style="margin-top:8px">{saveMsg}</div>{/if}
  </div>

  {#if score}
    <div class="card">
      <div class="tag">Fit Score · vs your first check-in</div>
      <div class="fit-score-row">
        <div class="fit-score-num">{score.score}</div>
        <div>
          <div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow={score.score} aria-label="Fit Score">
            <div class="fill calm" style="width:{score.score}%"></div>
          </div>
          <div class="sub">{score.explanation}</div>
        </div>
      </div>
    </div>
  {:else if checkIns.length === 1}
    <div class="card"><div class="sub">Baseline saved. Your Fit Score appears after the second check-in — 50 means “same as baseline”, above 50 means improving.</div></div>
  {/if}

  {#if trendMetrics.length > 0}
    <div class="card">
      <div class="tag">Trends</div>
      <h3>Every metric, <em>your</em> direction</h3>
      <div class="fit-trends">
        {#each trendMetrics as { metric, trend } (metric.key)}
          <div class="fit-trend">
            <div class="row">
              <b>{metric.label}</b>
              <span class="cnt">{trend.last !== null ? formatFitValue(metric.key, trend.last) : '—'}</span>
            </div>
            {#if trend.points.length > 1}
              <svg class="spark" viewBox="0 0 96 28" width="96" height="28" aria-hidden="true">
                <polyline points={sparklinePoints(trend.points.map((p) => p.value))} fill="none" stroke-width="2" />
              </svg>
              <div class="sub">
                {trend.deltaFirst !== null && trend.deltaFirst !== 0
                  ? `${trend.deltaFirst > 0 ? '+' : ''}${formatFitValue(metric.key, Math.abs(trend.deltaFirst)).replace(/^/, trend.deltaFirst > 0 ? '' : '−')} since first`
                  : 'unchanged since first'}
                {#if trend.deltaLast !== null && trend.deltaLast !== 0}
                  · {trend.deltaLast > 0 ? '+' : '−'}{formatFitValue(metric.key, Math.abs(trend.deltaLast))} since last
                {/if}
                {#if trend.improvementPct !== null}
                  · <span class={trend.improvementPct >= 0 ? 'ok' : ''}>{#if trend.improvementPct >= 0}<AltArrowUpBold class="app-icon" width="12" height="12" aria-hidden="true" />{:else}<AltArrowDownBold class="app-icon" width="12" height="12" aria-hidden="true" />{/if} {Math.abs(Math.round(trend.improvementPct))}%</span>
                {/if}
              </div>
            {:else}
              <div class="sub">Baseline set — trend after next check-in.</div>
            {/if}
          </div>
        {/each}
      </div>
    </div>
  {/if}

  {#if checkIns.length > 0}
    <div class="card">
      <div class="tag">Check-ins</div>
      {#each [...checkIns].reverse() as c (c.id)}
        <div class="dayrow">
          <span>
            <b>{formatDay(c.day)}</b>{#if c.baseline}<span class="tag" style="margin-left:6px">Baseline</span>{/if}
            <span class="sub"> · {Object.keys(c.values).length} metrics{c.notes ? ` · “${c.notes}”` : ''}</span>
          </span>
          <span class="track-actions">
            <button class="btn2" onclick={() => begin(c)}>Edit</button>
            <button class="btn2 btn-danger" onclick={() => removeCheckIn(c.id)}>Delete</button>
          </span>
        </div>
      {/each}
    </div>
  {/if}
{:else}
  {#snippet fitRail()}
    {#each groups as g, gi (g.label)}
      <button class="fit-stage-tab {activeGroup === gi ? 'on' : ''} {(g.size > 1 ? measureFilled === g.size : stageFilled(g.start)) ? 'done' : ''}" onclick={() => goToGroup(gi)} aria-current={activeGroup === gi ? 'true' : undefined} aria-label="Stage {gi + 1}: {g.label}{(g.size > 1 ? measureFilled === g.size : stageFilled(g.start)) ? ', filled' : ''}">
        <span class="scr-num">{#if g.size > 1 ? measureFilled === g.size : stageFilled(g.start)}<CheckBold class="app-icon" width="14" height="14" aria-hidden="true" />{:else}{gi + 1}{/if}</span><span>{g.label}{g.size > 1 ? ` · ${measureFilled}/7` : ''}</span>
      </button>
    {/each}
  {/snippet}
  {#snippet fitPreview()}
    {#if step < 7}
      <div class="surya-pose-head">
        {#if headerNum}<div class="surya-pose-num" aria-hidden="true">{headerNum.n}<span>/{headerNum.total}</span></div>{/if}
        <div class="surya-pose-titles">
          <h3 class="surya-sanskrit">{stageHeadline}</h3>
          <div class="surya-english">{step === 0 ? 'Weight + body comp' : tapeUnit === 'in' ? 'Tape · inches' : 'Tape · cm'}</div>
          <p class="surya-pose-cue">{stageCue}</p>
        </div>
        <span class="surya-breath">{stageKind}</span>
      </div>
      <div class="activity-media fit-media-grow">
        <img class="mascot mascot-anim-img" src={measureThumb(stages[step].keys[0]) ?? measureThumb('weightKg')} width="480" height="480" loading="lazy" decoding="async" alt="" aria-hidden="true" />
      </div>
      <div class="row surya-navrow">
        <button class="btn2" disabled={step === 0} onclick={() => goStep(step - 1)} aria-label="Previous measure step"><AltArrowLeftBold class="app-icon" width="18" height="18" aria-hidden="true" /> Prev</button>
        <span class="sub">{step + 1} of 7 · Measure</span>
        <button class="btn2" disabled={step >= 6} onclick={() => goStep(step + 1)} aria-label="Next measure step">Next <AltArrowRightBold class="app-icon" width="18" height="18" aria-hidden="true" /></button>
      </div>
    {:else if step - 7 < perfMetrics.length}
      {const metric = $derived(perfMetrics[step - 7])}
      <div class="surya-pose-head">
        {#if headerNum}<div class="surya-pose-num" aria-hidden="true">{headerNum.n}<span>/{headerNum.total}</span></div>{/if}
        <div class="surya-pose-titles">
          <h3 class="surya-sanskrit">{metric.label}</h3>
          <div class="surya-english">{metric.optional ? 'Optional test' : 'Capacity test'}</div>
          <p class="surya-pose-cue">{metricInstructions(metric, sex)}</p>
        </div>
        <span class="surya-breath">{metric.optional ? 'optional' : 'test'}</span>
      </div>
      <div class="activity-media fit-media-grow">
        <img class="mascot mascot-anim-img" src={perfArt(metric.key)} width="480" height="480" loading="lazy" decoding="async" alt="" aria-hidden="true" />
      </div>
    {:else}
      <div class="surya-pose-head">
        {#if headerNum}<div class="surya-pose-num" aria-hidden="true">{headerNum.n}<span>/{headerNum.total}</span></div>{/if}
        <div class="surya-pose-titles">
          <h3 class="surya-sanskrit">Review</h3>
          <div class="surya-english">{filledStages} of {totalSteps} steps filled</div>
          <p class="surya-pose-cue">Blank = skipped, no judgment.</p>
        </div>
        <span class="surya-breath">review</span>
      </div>
      <div class="sub">For {formatDay(draftDay)}. Blank = skipped, no judgment.</div>
      {#each FIT_METRICS as metric (metric.key)}
        {#if draftStr(metric.key)}
          <div class="dayrow">
            <span>{metric.label}{draftVariants[metric.key] ? ` · ${draftVariants[metric.key]}` : ''}</span>
            <b>{draft[metric.key]} {displayUnit(metric)}</b>
          </div>
        {/if}
      {/each}
      <label class="fit-field">Notes
        <input type="text" bind:value={draftNotes} placeholder="Sleep, soreness, travel, anything that explains the numbers" />
      </label>
      {#if saveMsg}<div class="err" role="alert">{saveMsg}</div>{/if}
    {/if}
  {/snippet}
  {#snippet fitSide()}
    {#if lastSavedAt}<div class="sub" role="status" style="margin-bottom:8px">Saved on this device · {new Date(lastSavedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}{storeProtected ? ' · storage protected' : ''}</div>{/if}
    {#if step < 7}
      {#if stages[step].label === 'Scale'}
        <div class="seg" role="group" aria-label="Weight unit">
          <button class={weightUnit === 'lb' ? 'on' : ''} onclick={() => (weightUnit = 'lb')}>lb</button>
          <button class={weightUnit === 'kg' ? 'on' : ''} onclick={() => (weightUnit = 'kg')}>kg</button>
        </div>
        <label class="fit-field">Weight ({displayUnit(FIT_METRIC_BY_KEY.get('weightKg')!)})
          <input type="number" inputmode="decimal" step="0.1" bind:value={draft.weightKg} onchange={() => void persistDraft()} placeholder="—" />
        </label>
        {#each stages[step].keys.slice(1) as key (key)}
          {const metric = FIT_METRIC_BY_KEY.get(key)!}
          <label class="fit-field">{metric.label} ({displayUnit(metric)})
            <input type="number" inputmode="decimal" step={metric.step} bind:value={draft[metric.key]} placeholder="—" />
          </label>
        {/each}
      {:else if stages[step].label === 'Arm' || stages[step].label === 'Thigh'}
        {const lm = $derived(FIT_METRIC_BY_KEY.get(stages[step].keys[0])!)}
        {const rm = $derived(FIT_METRIC_BY_KEY.get(stages[step].keys[1])!)}
        {const isArm = $derived(stages[step].label === 'Arm')}
        <div class="seg" role="group" aria-label="Tape unit">
          <button class={tapeUnit === 'in' ? 'on' : ''} onclick={() => (tapeUnit = 'in')}>inches</button>
          <button class={tapeUnit === 'cm' ? 'on' : ''} onclick={() => (tapeUnit = 'cm')}>cm</button>
        </div>
        <label class="fit-field">{lm.label} ({displayUnit(lm)})
          <input type="number" inputmode="decimal" step="0.5" bind:value={draft[lm.key]} onchange={() => void persistDraft()} placeholder="—" />
        </label>
        <label class="fit-same"><input type="checkbox" checked={isArm ? sameArm : sameThigh} onchange={(e) => { if (isArm) sameArm = e.currentTarget.checked; else sameThigh = e.currentTarget.checked; }} /> Same as left</label>
        <label class="fit-field">{rm.label} ({displayUnit(rm)})
          <input type="number" inputmode="decimal" step="0.5" bind:value={draft[rm.key]} onchange={() => void persistDraft()} disabled={isArm ? sameArm : sameThigh} placeholder={(isArm ? sameArm : sameThigh) ? 'Same as left' : '—'} />
        </label>
      {:else}
        {const metric = $derived(FIT_METRIC_BY_KEY.get(stages[step].keys[0])!)}
        <div class="seg" role="group" aria-label="Tape unit">
          <button class={tapeUnit === 'in' ? 'on' : ''} onclick={() => (tapeUnit = 'in')}>inches</button>
          <button class={tapeUnit === 'cm' ? 'on' : ''} onclick={() => (tapeUnit = 'cm')}>cm</button>
        </div>
        <label class="fit-field">{metric.label} ({displayUnit(metric)})
          <input type="number" inputmode="decimal" step={metric.step} bind:value={draft[metric.key]} placeholder="—" />
        </label>
      {/if}
    {:else if step - 7 < perfMetrics.length}
      {const metric = $derived(perfMetrics[step - 7])}
      {#if metric.timerSec && metric.timerSec > 0}
        <div class="fit-timer" aria-live="polite">{timerRunning || timerSec ? timerSec : metric.timerSec}s</div>
        <div class="row" style="flex-wrap:wrap">
          <button class="btn" onclick={() => startCountdown(metric.timerSec ?? 60, metric.key)} disabled={timerRunning}><PlayBold class="app-icon" width="1em" height="1em" aria-hidden="true" /> Start AMRAP · {metric.timerSec}s</button>
          <button class="btn2" onclick={() => stopAmrap(metric.key)} disabled={!timerRunning}>Stop</button>
        </div>
      {:else if metric.timerSec === 0}
        <div class="fit-timer" aria-live="polite">{timerSec}s</div>
        <div class="row" style="flex-wrap:wrap">
          <button class="btn" onclick={() => startCountUp(metric.key)} disabled={timerRunning}><PlayBold class="app-icon" width="1em" height="1em" aria-hidden="true" /> Start timer</button>
          <button class="btn2" onclick={() => stopCountUpInto(metric.key)} disabled={!timerRunning}>Stop &amp; record</button>
        </div>
      {/if}
      {#if metric.target}
        <div class="sub">AMRAP — {amrapTargetText(metric)} in {metric.timerSec}s. No tapping mid-set: enter your total when done.</div>
      {/if}
      {#if metric.counter && !metric.timerSec}
        <div class="fit-counter">
          <button class="btn2" onclick={() => { counter = Math.max(0, counter - 1); draft[metric.key] = String(counter); void persistDraft(); }} aria-label="One less rep">−</button>
          <button class="btn fit-tap" onclick={() => { counter += 1; draft[metric.key] = String(counter); void persistDraft(); }}>Tap per rep · {counter}</button>
          <button class="btn2" onclick={() => { counter += 1; draft[metric.key] = String(counter); void persistDraft(); }} aria-label="One more rep">+</button>
        </div>
      {/if}
      {#if metric.key === 'mileSec'}
        <label class="fit-field">{metric.label} (mm:ss)
          <input type="text" inputmode="numeric" bind:value={draft[metric.key]} onchange={() => void persistDraft()} placeholder="17:00" />
        </label>
        {#if draftStr('mileSec') && fromDisplay(metric, draftStr('mileSec'))}
          <div class="sub">≈ {(3600 / fromDisplay(metric, draftStr('mileSec'))!).toFixed(1)} mph over 1 mile</div>
        {/if}
      {:else}
        <label class="fit-field">{metric.label} ({metric.unit})
          <input type="number" inputmode="decimal" step={metric.step} bind:value={draft[metric.key]} onchange={() => void persistDraft()} placeholder="Skip = leave blank" />
        </label>
      {/if}
      {#if metric.variantHint}
        <label class="fit-field">Variant
          <input type="text" bind:value={draftVariants[metric.key]} placeholder={metric.variantHint} />
        </label>
      {/if}
    {:else}
      <div class="sub">
        {#if !baseline}
          First check-in — these stages become your baseline capability. Later check-ins retest the same stages against it.
        {:else}
          Baseline {formatDay(baseline.day)} — same stages each week, measured against it.
        {/if}
      </div>
    {/if}
  {/snippet}
  <div class="fit-h">
  <StartSurface
    rail={fitRail}
    preview={fitPreview}
    side={fitSide}
    eyebrow={baseline ? 'Weekly Fit Test' : 'Baseline Fit Test'}
    progressLabel={`${filledStages} of ${stages.length} steps filled`}
    progressPct={(filledStages / stages.length) * 100}
    primaryLabel={step < totalSteps - 1 ? 'Next' : 'Save check-in'}
    onPrimary={step < totalSteps - 1 ? () => goStep(step + 1) : save}
    hint={step === totalSteps - 1 ? 'Blank = skipped, no judgment.' : undefined}
  />
  </div>
{/if}
