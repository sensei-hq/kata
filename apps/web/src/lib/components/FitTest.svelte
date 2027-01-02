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
import { playCountdownNumber, stopCountdownSounds, tickBeep, PREP_SEC } from '$lib/sound';
import { convertSpeed, defaultUnitsForLocale, speedFromMileSec, speedLabel, type UnitsPref } from '$lib/units';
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
    units,
    onChange,
    onUnitsChange,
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
    /** Global unit preferences from the profile (display/entry only). */
    units?: UnitsPref;
    onUnitsChange?: (u: UnitsPref) => void;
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
    { label: 'Scale', keys: ['weightKg', 'bodyFatPct', 'muscleMassKg', 'visceralFat', 'waterPct', 'subcutaneousFatPct', 'boneMassKg', 'proteinPct', 'skeletalMusclePct'] as FitMetricKey[] },
    { label: 'Neck', keys: ['neckCm'] as FitMetricKey[] },
    { label: 'Chest', keys: ['chestCm'] as FitMetricKey[] },
    { label: 'Waist', keys: ['waistCm'] as FitMetricKey[] },
    { label: 'Hips', keys: ['hipCm'] as FitMetricKey[] },
    { label: 'Arm', keys: ['armCm', 'armRCm'] as FitMetricKey[] },
    { label: 'Thigh', keys: ['thighCm', 'thighRCm'] as FitMetricKey[] },
  ];
  // Flow steps: 7 measure stages, then per performance test the test
  // step + a recovery step (rest back down to resting HR), then
  // Review. Resting HR is the first performance stage.
  type FlowStep =
    | { kind: 'measure' }
    | { kind: 'perf'; metric: FitMetric }
    | { kind: 'recover'; metric: FitMetric }
    | { kind: 'review' };
  const needsRecovery = (m: FitMetric) => m.key !== 'restingHr';
  const flow: FlowStep[] = [
    ...Array.from({ length: 7 }, () => ({ kind: 'measure' as const })),
    ...perfMetrics.flatMap((m): FlowStep[] =>
      needsRecovery(m)
        ? [{ kind: 'perf', metric: m }, { kind: 'recover', metric: m }]
        : [{ kind: 'perf', metric: m }]
    ),
    { kind: 'review' }
  ];
  const totalSteps = flow.length;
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
    const f = flow[i];
    if (!f) return false;
    if (f.kind === 'review') return FIT_METRICS.some((m) => draftStr(m.key) !== '');
    if (f.kind === 'measure') return stages[i].keys.some((k) => draftStr(k) !== '');
    if (f.kind === 'perf') return draftStr(f.metric.key) !== '';
    return draftPostHr[f.metric.key] != null && String(draftPostHr[f.metric.key]).trim() !== '';
  }
  const baseline = $derived(baselineCheckIn(checkIns));
  let step = $state(0); // 0..stages-1; -1 = post-save overview
  const flowStep = $derived(flow[step]);
  const restingBpm = $derived(draftStr('restingHr') ? fromDisplay(FIT_METRIC_BY_KEY.get('restingHr')!, draftStr('restingHr')) : undefined);
  const stageHeadline = $derived(
    !flowStep
      ? 'Review'
      : flowStep.kind === 'measure'
        ? step === 0 ? 'Step on the scale' : stages[step].label
        : flowStep.kind === 'perf'
          ? flowStep.metric.label
          : flowStep.kind === 'recover'
            ? `Rest after ${flowStep.metric.label}`
            : 'Review'
  );
  const stageCue = $derived(
    !flowStep
      ? 'Blank = skipped, no judgment.'
      : flowStep.kind === 'measure'
        ? step === 0
          ? 'Weight and body comp in one reading — bare feet, dry soles.'
          : metricInstructions(FIT_METRIC_BY_KEY.get(stages[step].keys[0])!, sex)
        : flowStep.kind === 'perf'
          ? metricInstructions(flowStep.metric, sex)
          : flowStep.kind === 'recover'
            ? restingBpm
              ? `Rest until your heart rate is back near your resting ${restingBpm} bpm, then enter it below.`
              : 'Rest a moment until your breathing settles, then enter your heart rate.'
            : 'Blank = skipped, no judgment.'
  );
  const stageKind = $derived(
    !flowStep ? 'review'
    : flowStep.kind === 'measure' ? (step === 0 ? 'scale' : 'tape')
    : flowStep.kind === 'perf' ? (flowStep.metric.optional ? 'optional' : 'test')
    : flowStep.kind === 'recover' ? 'rest'
    : 'review'
  );
  // Hierarchical stages: Measure is one stage with 7 steps (Scale → tape
  // sites, cycled like Surya's stages); each perf test is its own stage.
  const groups = $derived([
    { label: 'Measure', start: 0, size: 7 },
    ...perfMetrics.map((m) => ({
      label: m.label,
      start: flow.findIndex((f) => f.kind === 'perf' && f.metric.key === m.key),
      size: needsRecovery(m) ? 2 : 1
    })),
    { label: 'Review', start: totalSteps - 1, size: 1 }
  ]);
  // Progress counts rail stage groups (11), matching the sidebar —
  // not internal flow steps (25 incl. recovery stages).
  const filledGroups = $derived(groups.filter((g, gi) => (gi === 0 ? measureFilled === g.size : stageFilled(g.start))).length);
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
  let draftLevels = $state<Partial<Record<FitMetricKey, number>>>({});
  let draftPostHr = $state<Partial<Record<FitMetricKey, string>>>({});
  let draftMileSpeed = $state('');
  let draftMileIndoor = $state(true);
  let lastSavedAt = $state<number | null>(null);
  let storeProtected = $state(false);
  let draftIsBaseline = false;
  let draftCreatedAt = 0;
  let sameArm = $state(true);
  let sameThigh = $state(true);
  const localeUnits = defaultUnitsForLocale();
  // Scale extras grouped semantically in 2-col row pairs:
  // fat (body fat % + subcutaneous %, then visceral + water %),
  // lean composition % (protein + skeletal muscle), mass (muscle + bone).
  const SCALE_EXTRA_ORDER: FitMetricKey[] = ['bodyFatPct', 'subcutaneousFatPct', 'visceralFat', 'waterPct', 'proteinPct', 'skeletalMusclePct', 'muscleMassKg', 'boneMassKg'];
  const scaleExtras = $derived(
    stages[0].keys.slice(1).map((k) => FIT_METRIC_BY_KEY.get(k)!).sort((a, b) => SCALE_EXTRA_ORDER.indexOf(a.key) - SCALE_EXTRA_ORDER.indexOf(b.key))
  );
  let weightOverride = $state<'kg' | 'lb' | null>(null);
  let tapeOverride = $state<'cm' | 'in' | null>(null);
  let distanceOverride = $state<'km' | 'mi' | null>(null);
  const weightUnit = $derived(weightOverride ?? units?.weight ?? localeUnits.weight);
  const tapeUnit = $derived(tapeOverride ?? units?.tape ?? localeUnits.tape);
  const distanceUnit = $derived(distanceOverride ?? units?.distance ?? localeUnits.distance);
  function setWeightUnit(u: 'kg' | 'lb') { weightOverride = u; onUnitsChange?.({ weight: u, tape: tapeUnit, distance: distanceUnit }); }
  function setTapeUnit(u: 'cm' | 'in') { tapeOverride = u; onUnitsChange?.({ weight: weightUnit, tape: u, distance: distanceUnit }); }
  function setDistanceUnit(u: 'km' | 'mi') { distanceOverride = u; onUnitsChange?.({ weight: weightUnit, tape: tapeUnit, distance: u }); composeMileVariant(); void persistDraft(); }
  let saveMsg = $state('');
  let editingId = $state<string | null>(null);

  // Per-test timer/counter.
  let timerSec = $state(0);
  let timerRunning = $state(false);
  let timerHandle: ReturnType<typeof setInterval> | null = null;
  let counter = $state(0);
  let timerKey: FitMetricKey | null = null;
  let timerMode = $state<'up' | 'down' | 'prep' | null>(null);
  let timerStartedAt = 0;
  let prepSec = $state(0);
  // Countdown voice is always on here; the on/off preference belongs
  // in Config (global sound setting), not on the Fit Test timer row.
  const audioOn = true;
  let pendingStart: (() => void) | null = null;

  function stopTimer() {
    // Stop means silent: cut any beep still sounding, not just
    // the interval that would have triggered the next one.
    stopCountdownSounds();
    if (timerHandle) clearInterval(timerHandle);
    timerHandle = null;
    timerRunning = false;
    prepSec = 0;
    pendingStart = null;
  }
  function beginTimed(key: FitMetricKey | undefined, start: () => void) {
    stopTimer();
    timerKey = key ?? null;
    timerMode = 'prep';
    timerStartedAt = 0;
    prepSec = PREP_SEC;
    timerRunning = true;
    pendingStart = start;
    playCountdownNumber(PREP_SEC, audioOn);
    timerHandle = setInterval(() => {
      prepSec -= 1;
      if (prepSec <= 0) {
        const s = pendingStart;
        pendingStart = null;
        prepSec = 0;
        playCountdownNumber(0, audioOn);
        s?.();
      } else {
        playCountdownNumber(prepSec, audioOn);
      }
    }, 1000);
  }
  function cancelPrep() {
    stopTimer();
    timerKey = null;
    timerMode = null;
    timerStartedAt = 0;
  }
  onDestroy(stopTimer);

  function recordTiming(key: FitMetricKey | null) {
    if (key && timerStartedAt) draftTimings[key] = { startedAt: timerStartedAt, stoppedAt: Date.now() };
  }
  function startCountdown(sec: number, key?: FitMetricKey) {
    beginTimed(key, () => {
      timerSec = sec;
      timerMode = 'down';
      timerStartedAt = Date.now();
      timerHandle = setInterval(() => {
        timerSec = Math.max(0, timerSec - 1);
        const elapsed = sec - timerSec;
        if (elapsed > 0 && elapsed % 10 === 0 && timerSec > 0) tickBeep(880, 0.06);
        if (timerSec === 0) {
          recordTiming(timerKey);
          timerKey = null;
          timerStartedAt = 0;
          // Silence first, then the completion beep — stopTimer now
          // stops sound, so beeping before it would cut the cue off.
          stopTimer();
          tickBeep(880, 0.25);
          void persistDraft();
        }
      }, 1000);
    });
  }
  function startCountUp(key?: FitMetricKey) {
    beginTimed(key, () => {
      timerSec = 0;
      timerMode = 'up';
      timerStartedAt = Date.now();
      timerHandle = setInterval(() => { timerSec += 1; if (timerSec % 10 === 0) tickBeep(880, 0.06); }, 1000);
    });
  }
  function finishTimer() {
    if (timerMode === 'prep') { cancelPrep(); return; }
    if (timerKey && timerMode === 'up') draft[timerKey] = String(timerSec);
    recordTiming(timerKey);
    timerKey = null;
    timerMode = null;
    timerStartedAt = 0;
  }
  function stopCountUpInto(key: FitMetricKey) {
    if (timerMode === 'prep') { cancelPrep(); return; }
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
    if (timerMode === 'prep') { cancelPrep(); return; }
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
    if (metric.key === 'weightKg' || metric.key === 'muscleMassKg' || metric.key === 'boneMassKg') {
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
    if (metric.key === 'weightKg' || metric.key === 'muscleMassKg' || metric.key === 'boneMassKg') {
      return Math.round((weightUnit === 'lb' ? n * 0.45359237 : n) * 100) / 100;
    }
    if (metric.unit === 'cm') {
      return Math.round((tapeUnit === 'in' ? n * 2.54 : n) * 10) / 10;
    }
    return n;
  }
  function displayUnit(metric: FitMetric): string {
    if (metric.key === 'weightKg' || metric.key === 'muscleMassKg' || metric.key === 'boneMassKg') return weightUnit;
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
    draftLevels = { ...((edit ?? todays)?.levels ?? {}) };
    draftPostHr = {};
    for (const [k, v] of Object.entries((edit ?? todays)?.postHr ?? {})) {
      if (v != null) draftPostHr[k as FitMetricKey] = String(v);
    }
    const mileVar = (edit ?? todays)?.variants?.mileSec ?? '';
    draftMileIndoor = !/outdoor/i.test(mileVar);
    const speedMatch = mileVar.match(/([\d.]+)\s*(mph|km\/h)/i);
    if (speedMatch) {
      const from = /km/i.test(speedMatch[2]) ? 'km' : 'mi';
      draftMileSpeed = String(Math.round(convertSpeed(parseFloat(speedMatch[1]), from, distanceUnit) * 10) / 10);
    } else {
      draftMileSpeed = '';
    }
    draftVariants = { ...((edit ?? todays)?.variants ?? {}) };
    // Legacy records: derive the level from the recorded variant name.
    const srcRec = edit ?? todays;
    if (srcRec) {
      for (const m of FIT_METRICS) {
        if (m.levels && draftLevels[m.key] == null) {
          const vi = m.levels.indexOf(srcRec.variants?.[m.key] ?? '');
          if (vi >= 0) draftLevels[m.key] = vi;
        }
      }
    }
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

  function selectLevel(metric: FitMetric, lv: number) {
    draftLevels[metric.key] = lv;
    if (metric.levels) draftVariants[metric.key] = metric.levels[lv];
    void persistDraft();
  }
  function stepLevel(metric: FitMetric, delta: number) {
    const cur = draftLevels[metric.key] ?? 0;
    const next = Math.min(Math.max(cur + delta, 0), (metric.levels?.length ?? 1) - 1);
    selectLevel(metric, next);
  }
  function composeMileVariant() {
    const parts: string[] = [draftMileIndoor ? 'indoor' : 'outdoor'];
    const sp = parseFloat(draftMileSpeed);
    if (Number.isFinite(sp)) parts.push(`${sp} ${speedLabel(distanceUnit)}`);
    draftVariants.mileSec = parts.join(' · ');
  }
  function setMileVariant(indoor: boolean) {
    draftMileIndoor = indoor;
    composeMileVariant();
    void persistDraft();
  }
  function postHrState(key: FitMetricKey): string {
    const raw = draftPostHr[key] != null ? String(draftPostHr[key]).trim() : '';
    if (!raw) return '';
    const v = parseFloat(raw);
    if (!Number.isFinite(v)) return '';
    if (restingBpm && v <= restingBpm + 5) return 'Near resting — ready for the next test.';
    return restingBpm ? 'Still elevated — rest a bit more if you can (continue anytime).' : 'Entered — continue when ready.';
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
    const levels = Object.fromEntries(Object.entries(draftLevels).filter(([, v]) => v != null)) as FitCheckIn['levels'];
    const hasLevels = !!levels && Object.keys(levels).length > 0;
    const postHr = Object.fromEntries(
      Object.entries(draftPostHr).map(([k, v]) => [k, parseFloat(v ?? '')]).filter(([, v]) => Number.isFinite(v))
    ) as FitCheckIn['postHr'];
    const hasPostHr = !!postHr && Object.keys(postHr).length > 0;
    if (Object.keys(values).length === 0 && !hasTimings && !hasLevels && !hasPostHr) return null;
    if (!draftCreatedAt) draftCreatedAt = Date.now();
    return {
      id: existing?.id ?? editingId ?? newId(),
      userId: activeUserId(),
      createdAt: existing?.createdAt ?? draftCreatedAt,
      updatedAt: Date.now(),
      day: draftDay,
      values,
      ...(hasTimings ? { timings: Object.fromEntries(timingEntries) as FitCheckIn['timings'] } : {}),
      ...(hasLevels ? { levels } : {}),
      ...(hasPostHr ? { postHr } : {}),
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
      : `Saved on this device for ${formatDay(record.day)} — sync failed; it uploads after you sign in (magic link) or on the next save.`;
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
      <button class="fit-stage-tab {activeGroup === gi ? 'on' : ''} {(gi === 0 ? measureFilled === g.size : stageFilled(g.start)) ? 'done' : ''}" onclick={() => goToGroup(gi)} aria-current={activeGroup === gi ? 'true' : undefined} aria-label="Stage {gi + 1}: {g.label}{(gi === 0 ? measureFilled === g.size : stageFilled(g.start)) ? ', filled' : ''}">
        <span class="scr-num">{#if gi === 0 ? measureFilled === g.size : stageFilled(g.start)}<CheckBold class="app-icon" width="14" height="14" aria-hidden="true" />{:else}{gi + 1}{/if}</span><span>{g.label}{gi === 0 ? ` · ${measureFilled}/7` : ''}</span>
      </button>
    {/each}
    <div class="fit-rail-progress">
      <div class="sub">{filledGroups} of {groups.length} stages filled</div>
      <span class="coin-stack" aria-hidden="true">{#each Array(10) as _, i}<span class="coin {i < Math.round(((filledGroups / groups.length) * 100) / 10) ? 'on' : ''}"></span>{/each}</span>
    </div>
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
    {:else if flowStep && flowStep.kind === 'perf'}
      {const metric = $derived(flowStep.metric)}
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
        {#if metric.levels}
          <div class="fit-level-nav" role="group" aria-label="Exercise level">
            <button class="fit-level-arrow" disabled={(draftLevels[metric.key] ?? 0) <= 0} onclick={() => stepLevel(metric, -1)} aria-label="Previous level">‹</button>
            <div class="fit-level-dots">
              {#each metric.levels as lv, li (lv)}
                <button class="fit-level-dot {(draftLevels[metric.key] ?? -1) === li ? 'on' : ''}" onclick={() => selectLevel(metric, li)} aria-current={(draftLevels[metric.key] ?? -1) === li ? 'true' : undefined} aria-label={`Level ${li}: ${lv}`}>{li}</button>
              {/each}
            </div>
            <button class="fit-level-arrow" disabled={(draftLevels[metric.key] ?? 0) >= metric.levels.length - 1} onclick={() => stepLevel(metric, 1)} aria-label="Next level">›</button>
          </div>
          <div class="fit-level-name">Level {draftLevels[metric.key] ?? '—'}{draftLevels[metric.key] != null ? ` · ${metric.levels[draftLevels[metric.key]!]}` : ' · pick your level'}</div>
        {/if}
      </div>
    {:else if flowStep && flowStep.kind === 'recover'}
      {const metric = $derived(flowStep.metric)}
      <div class="surya-pose-head">
        <div class="surya-pose-titles">
          <h3 class="surya-sanskrit">Rest after {metric.label}</h3>
          <div class="surya-english">Recovery</div>
          <p class="surya-pose-cue">{stageCue}</p>
        </div>
        <span class="surya-breath">rest</span>
      </div>
      <div class="activity-media fit-media-grow">
        <img class="mascot mascot-anim-img" src={assetUrl(sexBase === 'lin' ? 'lin-cheer.webp' : 'shao-cheer.webp')} width="480" height="480" loading="lazy" decoding="async" alt="" aria-hidden="true" />
      </div>
    {:else}
      <div class="surya-pose-head">
        {#if headerNum}<div class="surya-pose-num" aria-hidden="true">{headerNum.n}<span>/{headerNum.total}</span></div>{/if}
        <div class="surya-pose-titles">
          <h3 class="surya-sanskrit">Review</h3>
          <div class="surya-english">{filledGroups} of {groups.length} stages filled</div>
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
        <div class="seg fit-seg-lock" role="group" aria-label="Weight unit">
          <button class={weightUnit === 'lb' ? 'on' : ''} onclick={() => setWeightUnit('lb')}>lb</button>
          <button class={weightUnit === 'kg' ? 'on' : ''} onclick={() => setWeightUnit('kg')}>kg</button>
        </div>
        <label class="fit-field">Weight
          <span class="fit-input-wrap"><input type="number" inputmode="decimal" step="0.1" bind:value={draft.weightKg} onchange={() => void persistDraft()} placeholder="—" /><span class="fit-unit" aria-hidden="true">{displayUnit(FIT_METRIC_BY_KEY.get('weightKg')!)}</span></span>
        </label>
        <div class="fit-grid2">
          {#each scaleExtras as metric (metric.key)}
            <label class="fit-field">{metric.label}
              <span class="fit-input-wrap"><input type="number" inputmode="decimal" step={metric.step} bind:value={draft[metric.key]} onchange={() => void persistDraft()} placeholder="—" /><span class="fit-unit" aria-hidden="true">{displayUnit(metric)}</span></span>
            </label>
          {/each}
        </div>
        {#if draftStr('weightKg') && draftStr('bodyFatPct')}
          {const comp = $derived.by(() => {
            const kgVal = fromDisplay(FIT_METRIC_BY_KEY.get('weightKg')!, draftStr('weightKg'));
            const fatPct = parseFloat(String(draft.bodyFatPct ?? ''));
            if (!kgVal || !Number.isFinite(fatPct)) return null;
            const fatKg = (kgVal * fatPct) / 100;
            const shown = (v: number) => (weightUnit === 'lb' ? (v * 2.20462).toFixed(1) : v.toFixed(1));
            return `Fat mass ${shown(fatKg)} ${weightUnit} · Lean mass ${shown(kgVal - fatKg)} ${weightUnit} (computed)`;
          })}
          {#if comp}<div class="sub" role="status">{comp}</div>{/if}
        {/if}
      {:else if stages[step].label === 'Arm' || stages[step].label === 'Thigh'}
        {const lm = $derived(FIT_METRIC_BY_KEY.get(stages[step].keys[0])!)}
        {const rm = $derived(FIT_METRIC_BY_KEY.get(stages[step].keys[1])!)}
        {const isArm = $derived(stages[step].label === 'Arm')}
        <div class="seg fit-seg-lock" role="group" aria-label="Tape unit">
          <button class={tapeUnit === 'in' ? 'on' : ''} onclick={() => setTapeUnit('in')}>inches</button>
          <button class={tapeUnit === 'cm' ? 'on' : ''} onclick={() => setTapeUnit('cm')}>cm</button>
        </div>
        <label class="fit-field">{lm.label}
          <span class="fit-input-wrap"><input type="number" inputmode="decimal" step="0.5" bind:value={draft[lm.key]} onchange={() => void persistDraft()} placeholder="—" /><span class="fit-unit" aria-hidden="true">{displayUnit(lm)}</span></span>
        </label>
        <label class="fit-same"><input type="checkbox" checked={isArm ? sameArm : sameThigh} onchange={(e) => { if (isArm) sameArm = e.currentTarget.checked; else sameThigh = e.currentTarget.checked; }} /> Same as left</label>
        <label class="fit-field">{rm.label}
          <span class="fit-input-wrap"><input type="number" inputmode="decimal" step="0.5" bind:value={draft[rm.key]} onchange={() => void persistDraft()} disabled={isArm ? sameArm : sameThigh} placeholder={(isArm ? sameArm : sameThigh) ? 'Same as left' : '—'} /><span class="fit-unit" aria-hidden="true">{displayUnit(rm)}</span></span>
        </label>
      {:else}
        {const metric = $derived(FIT_METRIC_BY_KEY.get(stages[step].keys[0])!)}
        <div class="seg fit-seg-lock" role="group" aria-label="Tape unit">
          <button class={tapeUnit === 'in' ? 'on' : ''} onclick={() => setTapeUnit('in')}>inches</button>
          <button class={tapeUnit === 'cm' ? 'on' : ''} onclick={() => setTapeUnit('cm')}>cm</button>
        </div>
        <label class="fit-field">{metric.label}
          <span class="fit-input-wrap"><input type="number" inputmode="decimal" step={metric.step} bind:value={draft[metric.key]} onchange={() => void persistDraft()} placeholder="—" /><span class="fit-unit" aria-hidden="true">{displayUnit(metric)}</span></span>
        </label>
      {/if}
    {:else if flowStep && flowStep.kind === 'perf'}
      {const metric = $derived(flowStep.metric)}
      {#if metric.timerSec && metric.timerSec > 0}
        <div class="fit-timer" aria-live="polite">{timerMode === 'prep' ? `Ready… ${prepSec}s` : `${timerRunning || timerSec ? timerSec : metric.timerSec}s`}</div>
        <div class="row" style="flex-wrap:wrap">
          <button class="btn" onclick={() => startCountdown(metric.timerSec ?? 60, metric.key)} disabled={timerRunning}><PlayBold class="app-icon" width="1em" height="1em" aria-hidden="true" /> Start AMRAP · {metric.timerSec}s</button>
          <button class="btn2" onclick={() => stopAmrap(metric.key)} disabled={!timerRunning}>Stop</button>
        </div>
      {:else if metric.timerSec === 0}
        <div class="fit-timer" aria-live="polite">{timerMode === 'prep' ? `Ready… ${prepSec}s` : `${timerSec}s`}</div>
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
          <div class="sub">≈ {speedFromMileSec(fromDisplay(metric, draftStr('mileSec'))!, distanceUnit).toFixed(1)} {speedLabel(distanceUnit)} over 1 mile</div>
        {/if}
        <div class="seg" role="group" aria-label="Walk location">
          <button class={draftMileIndoor ? 'on' : ''} onclick={() => setMileVariant(true)}>Indoor</button>
          <button class={!draftMileIndoor ? 'on' : ''} onclick={() => setMileVariant(false)}>Outdoor</button>
        </div>
        <div class="seg fit-seg-lock" role="group" aria-label="Speed unit">
          <button class={distanceUnit === 'mi' ? 'on' : ''} onclick={() => setDistanceUnit('mi')}>mph</button>
          <button class={distanceUnit === 'km' ? 'on' : ''} onclick={() => setDistanceUnit('km')}>km/h</button>
        </div>
        <label class="fit-field">Speed
          <span class="fit-input-wrap"><input type="number" inputmode="decimal" step="0.1" bind:value={draftMileSpeed} onchange={() => { composeMileVariant(); void persistDraft(); }} placeholder="4" /><span class="fit-unit" aria-hidden="true">{speedLabel(distanceUnit)}</span></span>
        </label>
      {:else}
        <label class="fit-field">{metric.label}
          <span class="fit-input-wrap"><input type="number" inputmode="decimal" step={metric.step} bind:value={draft[metric.key]} onchange={() => void persistDraft()} placeholder="Skip = leave blank" /><span class="fit-unit" aria-hidden="true">{metric.unit}</span></span>
        </label>
      {/if}
      {#if metric.variantHint && metric.key !== 'mileSec'}
        <label class="fit-field">Variant
          <input type="text" bind:value={draftVariants[metric.key]} onchange={() => void persistDraft()} placeholder={metric.variantHint} />
        </label>
      {/if}
    {:else if flowStep && flowStep.kind === 'recover'}
      {const metric = $derived(flowStep.metric)}
      <div class="sub">Rest until your heart rate is back near resting{restingBpm ? ` (${restingBpm} bpm)` : ''} — then enter it.</div>
      <label class="fit-field">Heart rate now
        <span class="fit-input-wrap"><input type="number" inputmode="numeric" bind:value={draftPostHr[metric.key]} onchange={() => void persistDraft()} placeholder="—" /><span class="fit-unit" aria-hidden="true">bpm</span></span>
      </label>
      {#if postHrState(metric.key)}<div class="sub" role="status">{postHrState(metric.key)}</div>{/if}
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
    progressLabel={`${filledGroups} of ${groups.length} stages filled`}
    progressPct={(filledGroups / groups.length) * 100}
    hideProgress
    primaryLabel={step < totalSteps - 1 ? 'Next' : 'Save check-in'}
    onPrimary={step < totalSteps - 1 ? () => goStep(step + 1) : save}
    hint={step === totalSteps - 1 ? 'Blank = skipped, no judgment.' : undefined}
  />
  </div>
{/if}
