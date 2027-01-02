<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { goto } from '$app/navigation';
  import { buildLesMillsSchedule, DAILY_108, DAILY_TARGET_TOTAL, LESMILLS_EXERCISES, trackDisplayTitle, youtubeTrackFor, type ScheduleDay, type Track } from '$lib/seed';
  import { basisFromCorrection, classifyVideoCompletion, completedTrackIds, dayTotals, formatClock, formatDuration, partialTrackSessions, sessionStatus } from '$lib/logic';
  import { dateKey, formatDay, shiftDateKey } from '$lib/dates';
  import { db, deleteAvatarPhoto, eraseUserData, exportAll, importAll, loadAvatarPhoto, loadDietState, loadDirHandle, loadExerciseState, loadFitState, loadMediaLinks, loadPlanState, loadProfiles, reassignUserId, resetAll, saveAvatarPhoto, saveMediaLinks, saveDirHandle, saveUserProfile } from '$lib/db';
  import { AVATAR_STAGES, activeDayCount, avatarSrc, clampStage, currentStreak, defaultAvatarSettings, stageInfo, suggestStage, type AvatarBase } from '$lib/avatar';
  import { ensureReadPermission, pickDirectory, readCover, readFile, supportsDirectoryPicker, type DirHandleLike } from '$lib/fsaccess';
  import { LIBRARY, LIB_CATEGORIES, LIB_VARIANT_ANIMS, type LibEntry } from '$lib/library';
  import { addToWorkout, BUILDER_CATALOG, buildCustomProgram, expandSets, filterLibrary, focusTagsFor, FOCUS_FILTERS, moveInWorkout, plannedTotal, removeFromWorkout, type FocusFilter } from '$lib/custom';
  import { buildYoutubeProgram, calendarFromInfo, enrichYoutubeInput, inferYoutubeMeta, parseIso8601Duration, parseYoutubePlaylistUrl, validateYoutubePlaylistInput, watchUrlForItem, type YtCalendarItem, type YoutubePlaylistInfo, type YoutubePlaylistInput } from '$lib/ytPlaylist';
  import {
    clampCount, completePracticeIfDue, createPracticeTimer, practiceElapsedSec,
    practiceProgress, practiceRemainingSec, progressFraction, resetPractice,
    setPracticePreset, setPracticeRunning, togglePractice, wrapIndex, type PracticeTimer
  } from '$lib/focus';
  import {
    DEFAULT_GAP_SEC, DEFAULT_STAGE_SEC, SET_REST_SEC, animSecFor, nextGapSec,
    repPosition, stagePosition
  } from '$lib/cadence';
  import { playCountdownNumber, stopCountdownSounds, PREP_SEC } from '$lib/sound';
  import { resolveUnits, systemForUnits, unitsForSystem, type UnitsPref } from '$lib/units';
  import { SURYA_REFERENCE_URL, leadLegForRound } from '$lib/surya';
  import { LOAD_OPTIONS, composeLoad, splitLoad } from '$lib/load';
  import { LOCAL_USER_ID, activeUserId, newId, setActiveUserId, type AvatarSettings, type AvatarSnapshot, type ExerciseState, type ManualActivityInput, type PauseInterval, type SessionRecord, type SessionStatus, type TrackSettings, type TrackingMode, type WeightRecord } from '$lib/types';

  import { ROUTE_PATHS, activityParamsFor, activityPath, activeProgramPath, programPath, timerParamsFor, type RouteView } from '$lib/routes';
  import DayDetail, { type ExerciseMeta } from '$lib/components/DayDetail.svelte';
  import FitTest from '$lib/components/FitTest.svelte';
  import IntervalTimer from '$lib/components/IntervalTimer.svelte';
  import { INTERVAL_PRESETS, normalizeIntervalConfig } from '$lib/intervals';
  import Onboarding from '$lib/components/Onboarding.svelte';
  import LoginGate from '$lib/components/LoginGate.svelte';
  import ProfileAvatar from '$lib/components/ProfileAvatar.svelte';
  import MediaScan from '$lib/components/MediaScan.svelte';
  import type { MediaLink } from '$lib/mediaScan';
  import AddActivity from '$lib/components/AddActivity.svelte';
  import { assetUrl } from '$lib/assets';
import HomeBold from '~icons/solar/home-bold';
import SunBold from '~icons/solar/sun-bold';
import CalendarBold from '~icons/solar/calendar-bold';
import CalendarMinimalisticBold from '~icons/solar/calendar-minimalistic-bold';
import SettingsBold from '~icons/solar/settings-bold';
import HamburgerBold from '~icons/solar/hamburger-menu-bold';
import AltArrowLeftBold from '~icons/solar/alt-arrow-left-bold';
import AltArrowRightBold from '~icons/solar/alt-arrow-right-bold';
import AltArrowUpBold from '~icons/solar/alt-arrow-up-bold';
import AltArrowDownBold from '~icons/solar/alt-arrow-down-bold';
import PlayBold from '~icons/solar/play-bold';
import PauseBold from '~icons/solar/pause-bold';
import VolumeLoudBold from '~icons/solar/volume-loud-bold';
import VolumeCrossBold from '~icons/solar/volume-cross-bold';
import FullScreenBold from '~icons/solar/full-screen-bold';
import FireBold from '~icons/solar/fire-bold';
import CheckBold from '~icons/solar/check-bold';
import CloseBold from '~icons/solar/close-bold';
import CameraBold from '~icons/solar/camera-bold';
import LockBold from '~icons/solar/lock-bold';
import GalleryBold from '~icons/solar/gallery-bold';
import ConfettiBold from '~icons/solar/confetti-bold';
import MoonBold from '~icons/solar/moon-bold';
import TvBold from '~icons/solar/tv-bold';
import DangerBold from '~icons/solar/danger-bold';
  import { deleteAuthUserViaWorker, deleteRemoteUserData, fetchRemoteDisplayName, fetchRemoteProfile, requestMagicLink, signOutAuth, subscribeAuthUser, supabaseEnabled, upsertRemoteDisplayName, upsertRemoteProfile, waitForAuthUser } from '$lib/supabase';
  import { loadDbExercises, mergeDbExercises } from '$lib/catalog';
  import { profileToRemoteRow, pullSyncDocs, pushSyncDocs, queueSyncPush, remoteRowToProfilePatch, subscribeSyncStatus, syncIndicator, syncNow, type SyncStatus } from '$lib/sync';
  import Diet from '$lib/components/Diet.svelte';
  import StagedExerciseGuide from '$lib/components/StagedExerciseGuide.svelte';
  import StartSurface from '$lib/components/StartSurface.svelte';
  import PlanCard from '$lib/components/PlanCard.svelte';
  import { absVariantTile, categoryTile, exerciseTile, libraryTile, programTile } from '$lib/tiles';
  import { DAY_STATE_LEGEND, dayState, sessionState } from '$lib/daystate';
  import {
    baselineCheckIn, capabilityLevel, daily108Readiness, defaultFitSettings, effectiveLevel, fitDueInfo, fitScore, stageWithFitScore,
    type FitCheckIn, type FitSettings, type PlanDirection
  } from '$lib/fittest';
  import { findProfileForSession, gateStateFor, SESSION_KEY, sessionKeyFor, sexBaseForProfile, userIdForEmail, type UserProfile } from '$lib/profile';
  import {
    defaultDietSettings, dietAdherence, seedMealTemplates,
    type DietLog, type DietSettings, type MealTemplate
  } from '$lib/diet';
  import {
    monthGrid, monthLabel, shiftMonthKey, summarizeDay, summarizeMonth, weekDates,
    type BlockTrackSummary
  } from '$lib/planviews';
  import {
    activeBlockEntry, addSuggestedProgram, advanceBlock, blockEndDate, combinedLoadSummary, currentPrograms, entryStartedOn, planSuggestions,
    defaultPlan, futurePrograms, includedPrograms, isIncluded, moveProgram, planEntry,
    projectedBlocks, queuedBlockEntries, reactivateBlock, renamePlan, resolveProgram,
    seedPrograms, setBlockDuration, setBlockStart, setEntryRole, toggleProgram, YOUTUBE_PROGRAM_LINKS, YOUTUBE_SESSION_MINUTES, youtubeMinutesFor, youtubeUrlFor,
    type CustomExercise, type Difficulty, type Plan, type Program
  } from '$lib/plan';
  type OverlayView = 'setup' | 'session' | 'correct' | 'stopconfirm' | 'edit';
  /** 'lm' / 'daily' are internal aliases for the two program pages. */
  type View = RouteView | OverlayView | 'lm' | 'daily';

  interface Active {
    kind: 'lesmills' | 'daily108';
    title: string;
    day: string;
    startTs: number;
    endTs: number | null;
    pauses: PauseInterval[];
    running: boolean;
    runningSince: number;
    accumulatedSec: number;
    // lesmills
    track?: Track;
    /** Resuming a partial session: same record id/day/startTs preserved. */
    resumeSessionId?: string;
    resumeCreatedAt?: number;
    seekToSec?: number;
    notes?: string;
    // daily108
    exerciseId?: string;
    mode?: TrackingMode;
    variant?: string;
    planSets?: number;
    planReps?: number;
    targetReps?: number;
    sets?: { reps: number; done: boolean }[];
    tapped?: number;
  }

  const schedule: ScheduleDay[] = buildLesMillsSchedule();
  const scheduleByDate = new Map(schedule.map((d) => [d.date, d]));
  const scanCatalog = $derived.by(() => {
    const yt = [...futurePrograms().filter((p) => YOUTUBE_PROGRAM_LINKS[p.slug]), ...programs.filter((p) => p.youtube)]
      .map((p) => ({ key: p.name, title: p.name, videoFile: '' }));
    return [...new Map([...schedule.flatMap((d) => d.tracks), ...yt].map((t) => [t.title, { key: t.title, title: t.title, videoFile: t.videoFile }])).values()];
  });
  let todayKey = $state(dateKey(new Date()));
  const initialDate = dateKey(new Date());

  let {
    routeView = 'today',
    programParam = null,
    routeSearch = ''
  }: { routeView?: RouteView; programParam?: string | null; routeSearch?: string } = $props();
  let overlay = $state<OverlayView | null>(null);
  // Activity route (/activity?date&exercise|track): remembered defaults
  // and the live session share one screen — phase picks which of the
  // existing setup/session panels renders (init effect below).
  let activityPhase = $state<'setup' | 'session'>('setup');
  let activityTrack = $state<BlockTrackSummary | null>(null);
  let activityPractice = $state<LibEntry | null>(null);
  let practiceTimer = $state<PracticeTimer>(createPracticeTimer());
  let activityKey = $state('');

  // TV-style configure menu: big tiles, roving arrow-key focus.
  const CONFIGURE_TILES = [
    { href: '/', label: 'Today', hint: 'Plan + workouts' },
    { href: '/week', label: 'Week', hint: 'This week at a glance' },
    { href: '/month', label: 'Month', hint: 'Month grid + detail' },
    { href: '/active', label: 'Active', hint: 'Sessions in progress' },
    { href: '/programs', label: 'Programs', hint: 'Programs & calendars' },
    { href: '/library', label: 'Library', hint: '64-move library + practice' },
    { href: '/builder', label: 'Build your plan', hint: 'Custom workout, sets × reps your way' },
    { href: '/diet', label: 'Diet', hint: 'OMAD planner' },
    { href: '/progress', label: 'Progress', hint: 'My Chibi, Fit Test & trends' },
    { href: '/history', label: 'History', hint: 'Session log' },
    { href: '/settings', label: 'Settings', hint: 'Export, import & data' },
    { href: '/timer', label: 'Interval timer', hint: 'Tabata & work/rest intervals' }
  ] as const;
  // Build-your-own workout builder state.
  let builderName = $state('');
  let builderQuery = $state('');
  let builderFocus = $state<FocusFilter>('all');
  let builderWorkout = $state<CustomExercise[]>([]);
  const builderCatalog = $derived(filterLibrary(BUILDER_CATALOG, builderFocus, builderQuery));
  let pendingCustom = $state<{ exerciseId: string; total: number; variant?: string } | null>(null);
  function builderHas(e: LibEntry): boolean {
    return !!e.daily108 && builderWorkout.some((x) => x.exerciseId === e.daily108!.exerciseId && x.variant === e.daily108!.variant);
  }
  function builderAdd(e: LibEntry) {
    if (!e.daily108) return;
    builderWorkout = addToWorkout(builderWorkout, { exerciseId: e.daily108.exerciseId, variant: e.daily108.variant, sets: 3, reps: 12, pattern: 'flat' });
  }
  function builderNameFor(ex: CustomExercise): string {
    return BUILDER_CATALOG.find((l) => l.daily108?.exerciseId === ex.exerciseId && l.daily108?.variant === ex.variant)?.name ?? ex.exerciseId;
  }
  function customFromToday(ex: CustomExercise) {
    pendingCustom = { exerciseId: ex.exerciseId, total: plannedTotal(ex), variant: ex.variant };
    const i = DAILY_108.findIndex((d) => d.id === ex.exerciseId);
    if (i >= 0) exerciseFromDay(i, '/');
  }
  let showAddYt = $state(false);
  let ytLink = $state('');
  let ytTitle = $state('');
  let ytCreator = $state('');
  let ytDifficulty = $state<Difficulty>('intermediate');
  let ytMinutes = $state(20);
  let ytOwnership = $state<'mine' | 'theirs'>('mine');
  let ytVisibility = $state<'private' | 'public-catalog'>('private');
  let ytConfirmPublic = $state(false);
  let ytAddToPlan = $state(true);
  let ytErrors = $state<string[]>([]);
  let ytFetchedItems = $state<YtCalendarItem[]>([]);
  let ytFetchedFor = $state('');
  let ytInfoMsg = $state('');
  function ytTitleChanged() {
    const inf = inferYoutubeMeta(ytTitle);
    ytDifficulty = inf.difficulty;
    ytMinutes = inf.sessionMinutes;
  }
  async function fetchYtInfo() {
    ytInfoMsg = '';
    const parsed = parseYoutubePlaylistUrl(ytLink);
    if (!parsed) {
      ytErrors = ['Paste a playlist link first.'];
      return;
    }
    try {
      // Key lives server-side in the Worker (YT_API_KEY secret) — the
      // browser only ever calls same-origin /api/yt/* (see src/worker.ts).
      const plRes = await fetch(`/api/yt/playlists?part=snippet&id=${parsed.playlistId}`);
      if (!plRes.ok) {
        ytInfoMsg = 'Auto-fill unavailable (YouTube key configured server-side in Cloudflare) — fill title/creator manually below.';
        return;
      }
      const pl = await plRes.json();
      const sn = pl?.items?.[0]?.snippet;
      let items: YtCalendarItem[] = [];
      let pageToken = '';
      for (let pg = 0; pg < 2 && items.length < 100; pg++) {
        const res = await fetch(`/api/yt/playlistItems?part=snippet&playlistId=${parsed.playlistId}&maxResults=50${pageToken ? `&pageToken=${pageToken}` : ''}`);
        const data = await res.json();
        for (const it of data?.items ?? []) {
          const s = it?.snippet;
          const vid = s?.resourceId?.videoId;
          if (vid && s?.title) items.push({ videoId: vid, title: s.title });
        }
        pageToken = data?.nextPageToken ?? '';
        if (!pageToken) break;
      }
      if (items.length) {
        const vRes = await fetch(`/api/yt/videos?part=contentDetails&id=${items.map((i) => i.videoId).join(',')}`);
        const vData = await vRes.json();
        const dur = new Map<string, number>();
        for (const v of vData?.items ?? []) {
          const sec = parseIso8601Duration(v?.contentDetails?.duration ?? '');
          if (v?.id && sec != null) dur.set(v.id, sec);
        }
        items = items.map((i) => ({ ...i, durationSec: dur.get(i.videoId) }));
      }
      const info: YoutubePlaylistInfo = { title: sn?.title, channelTitle: sn?.channelTitle, items };
      const en = enrichYoutubeInput({ title: ytTitle, url: ytLink, creator: ytCreator, difficulty: ytDifficulty, sessionMinutes: ytMinutes, ownership: ytOwnership, visibility: ytVisibility, confirmPublic: ytConfirmPublic }, info);
      if (!ytTitle.trim() && en.title) {
        ytTitle = en.title;
        ytDifficulty = inferYoutubeMeta(en.title).difficulty;
      }
      if (!ytCreator.trim() && en.creator) ytCreator = en.creator;
      ytMinutes = en.sessionMinutes;
      ytFetchedItems = calendarFromInfo(info);
      ytFetchedFor = parsed.playlistId;
      ytInfoMsg = items.length
        ? `Found “${en.title || parsed.playlistId}” · ${items.length} videos${sn?.channelTitle ? ` from ${sn.channelTitle}` : ''} — saving adds them as calendar days.`
        : 'Playlist found, but no videos were returned — fill the fields manually.';
    } catch {
      ytInfoMsg = 'Could not fetch playlist info — fill the fields manually.';
    }
  }
  async function saveYoutubePlaylist() {
    const input: YoutubePlaylistInput = {
      title: ytTitle, url: ytLink, creator: ytCreator, difficulty: ytDifficulty,
      sessionMinutes: ytMinutes, ownership: ytOwnership, visibility: ytVisibility, confirmPublic: ytConfirmPublic
    };
    ytErrors = validateYoutubePlaylistInput(input);
    if (ytErrors.length) return;
    const parsed = parseYoutubePlaylistUrl(ytLink)!;
    if (programs.some((p) => p.youtube?.playlistId === parsed.playlistId)) {
      ytErrors = ['This playlist is already in your library.'];
      return;
    }
    const program = buildYoutubeProgram(input, activeUserId(), undefined, ytFetchedFor === parsed.playlistId ? ytFetchedItems : undefined);
    await db.put('programs', program);
    programs = [...programs, program];
    if (ytAddToPlan) await persistPlan(addSuggestedProgram(plan, program, todayKey));
    planMsg = ytVisibility === 'public-catalog'
      ? `${program.name} saved${ytAddToPlan ? ' and added to your plan' : ''} — marked for the public catalog (published with the next reviewed catalog update).`
      : `${program.name} saved privately${ytAddToPlan ? ' and added to your plan' : ''}.`;
    if (ytFetchedFor === parsed.playlistId && ytFetchedItems.length) planMsg += ` Calendar: ${ytFetchedItems.length} video days.`;
    ytFetchedItems = [];
    ytFetchedFor = '';
    ytInfoMsg = '';
    ytLink = '';
    ytTitle = '';
    ytCreator = '';
    ytConfirmPublic = false;
    ytErrors = [];
    showAddYt = false;
  }
  // Interval timer (standalone + custom-workout deep links).
  let timerSlug = $state('push-standard');
  let timerPreset = $state('tabata');
  let timerWork = $state(20);
  let timerRest = $state(10);
  let timerRounds = $state(8);
  let timerPrep = $state(10);
  const timerEntry = $derived(BUILDER_CATALOG.find((e) => e.slug === timerSlug) ?? BUILDER_CATALOG.find((e) => e.daily108));
  const timerTile = $derived(timerEntry ? libraryTile(timerEntry) : null);
  const timerConfig = $derived(normalizeIntervalConfig({ workSec: timerWork, restSec: timerRest, rounds: timerRounds, prepSec: timerPrep }));
  function applyTimerPreset(id: string) {
    timerPreset = id;
    const c = INTERVAL_PRESETS[id]?.config;
    if (!c) return;
    timerWork = c.workSec;
    timerRest = c.restSec;
    timerRounds = c.rounds;
    timerPrep = c.prepSec;
  }
  $effect(() => {
    if (routeView !== 'timer') return;
    const p = timerParamsFor(window.location.search);
    if (p.exerciseSlug) timerSlug = p.exerciseSlug;
    if (p.workSec != null) timerWork = p.workSec;
    if (p.restSec != null) timerRest = p.restSec;
    if (p.rounds != null) timerRounds = p.rounds;
    if (p.prepSec != null) timerPrep = p.prepSec;
    if (p.workSec != null || p.restSec != null || p.rounds != null) timerPreset = 'custom';
  });
  function logIntervalSession(elapsedSec: number) {
    const e = timerEntry;
    if (!e?.daily108) return;
    const now = Date.now();
    const rec: SessionRecord = {
      id: newId(), userId: activeUserId(), createdAt: now, updatedAt: now,
      kind: 'daily108', day: todayKey, startTs: now - elapsedSec * 1000, endTs: now,
      pauses: [], timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'local',
      elapsedSec: Math.round(elapsedSec), title: e.name, status: 'completed',
      exerciseId: e.daily108.exerciseId, variant: e.daily108.variant,
      plannedSets: timerConfig.rounds, actualSets: timerConfig.rounds, plannedReps: 0, actualReps: 0
    };
    void db.put('sessions', rec).then(() => {
      sessions = [...sessions, rec];
      planMsg = `Interval logged: ${e.name} — ${timerConfig.rounds} rounds.`;
    });
  }
  function timerFromCustom(ex: CustomExercise) {
    if (!ex.interval) return;
    const entry = BUILDER_CATALOG.find((e) => e.daily108?.exerciseId === ex.exerciseId && e.daily108?.variant === ex.variant);
    const qs = new URLSearchParams({ ex: entry?.slug ?? '', work: String(ex.interval.workSec), rest: String(ex.interval.restSec), rounds: String(ex.interval.rounds), prep: '3' });
    goPath(`/timer?${qs.toString()}`);
  }
  function intervalDoneCount(ex: CustomExercise): number {
    if (!ex.interval) return 0;
    return sessions.filter((s) => s.day === selectedDate && s.exerciseId === ex.exerciseId && s.plannedReps === 0 && s.actualSets === ex.interval!.rounds).length;
  }
  async function saveBuilder() {
    if (!builderWorkout.length) return;
    const program = buildCustomProgram(builderName || 'Custom workout', builderWorkout, activeUserId());
    await db.put('programs', program);
    programs = [...programs, program];
    const next = addSuggestedProgram(plan, program, todayKey);
    planMsg = `${program.name} added — find it on Today.`;
    builderWorkout = [];
    builderName = '';
    await persistPlan(next);
    goPath('/');
  }
  let tvIndex = $state(0);
  function onTvKey(e: KeyboardEvent) {
    const last = CONFIGURE_TILES.length - 1;
    let next = tvIndex;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = tvIndex >= last ? 0 : tvIndex + 1;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = tvIndex <= 0 ? last : tvIndex - 1;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = last;
    else if (e.key === 'Escape') {
      goPath('/');
      return;
    } else return;
    e.preventDefault();
    tvIndex = next;
    document.querySelectorAll<HTMLElement>('.tv-tile')[next]?.focus();
  }
  $effect(() => {
    if (view !== 'configure') return;
    tvIndex = 0;
    queueMicrotask(() => document.querySelector<HTMLElement>('.tv-tile')?.focus());
  });
  const view = $derived<View>(
    overlay ??
      (routeView === 'activity'
        ? activityPhase === 'session'
          ? 'session'
          : activityTrack || activityPractice
            ? 'activity'
            : 'setup'
        : routeView)
  );
  // Apply /activity params whenever the route (re)enters — pure parse
  // in $lib/routes, applied to App-owned state like pickExercise does.
  $effect(() => {
    if (routeView !== 'activity') {
      activityKey = '';
      return;
    }
    if (!loaded) return;
    const key = routeSearch;
    if (key === activityKey) return;
    activityKey = key;
    const p = activityParamsFor(key);
    if (p.date) openPlanDay(p.date);
    returnPath = p.from ?? '/';
    if (p.practiceId) {
      const entry = LIBRARY.find((e) => e.slug === p.practiceId);
      if (!entry) {
        goPath('/library');
        return;
      }
      activityPractice = entry;
      activityTrack = null;
      practiceTimer = createPracticeTimer();
      activityPhase = 'setup';
    } else if (p.trackId) {
      const summary = summaryFor(p.date ?? selectedDate).block.tracks.find(
        (t) => t.track.id === p.trackId
      );
      if (!summary) {
        goPath('/');
        return;
      }
      activityTrack = summary;
      activityPractice = null;
      activityPhase = 'setup';
    } else if (p.exerciseId) {
      const i = DAILY_108.findIndex((e) => e.id === p.exerciseId);
      if (i < 0) {
        goPath('/');
        return;
      }
      activityTrack = null;
      activityPractice = null;
      prepareExercise(i);
      activityPhase = 'setup';
    }
  });

  let lmCalMode = $state<'week' | 'full'>('week');
  let selectedDate = $state(initialDate);

  // Midnight rollover for long-lived PWA sessions: advance todayKey
  // (and the selected day when the user is still sitting on it).
  let prevTodayKey = dateKey(new Date());
  $effect(() => {
    const t = setInterval(() => {
      const nowKey = dateKey(new Date());
      if (nowKey !== todayKey) {
        if (selectedDate === prevTodayKey) selectedDate = nowKey;
        prevTodayKey = nowKey;
        todayKey = nowKey;
      }
    }, 30_000);
    return () => clearInterval(t);
  });
  // Week/Month anchors + where a session returns to after log/discard,
  // so starting from Today/Week/Month lands back on that same view/day.
  let weekAnchor = $state(initialDate);
  let monthAnchor = $state(initialDate.slice(0, 7));
  let returnPath = $state('/');
  let sessions = $state<SessionRecord[]>([]);
  let exState = $state<ExerciseState[]>([]);
  let weights = $state<WeightRecord[]>([]);
  let trackSettings = $state<TrackSettings[]>([]);
  // One active plan composed of programs (mix & match in /programs).
  let programs = $state<Program[]>(seedPrograms());
  let plan = $state<Plan>(defaultPlan());
  let railIdle = $state(false);
  let railTimer: ReturnType<typeof setTimeout> | undefined;
  function wakeRail() {
    railIdle = false;
    clearTimeout(railTimer);
    railTimer = setTimeout(() => { railIdle = true; }, 2600);
  }
  let planNameInput = $state('My Plan');
  let planMsg = $state('');
  let loaded = $state(false);
  let errorMsg = $state('');
  // Motion gate: static until mount so reduced-motion users never
  // download/play animations (duo logo, exercise loops).
  let motionAllowed = $state(false);
  // Daily 108 card whose exercise animation is showing (hover/focus).
  let animCardId = $state<string | null>(null);
  // Abs option tile currently hovered/focused (its loop previews).
  let hoverAbsVariant = $state<string | null>(null);
  // Exercise Library filters + detail.
  let libQuery = $state('');
  let libCat = $state<string>('all');
  let libDiff = $state<string>('all');
  let libEquip = $state<string>('all');
  let libType = $state<string>('all');
  let hoverLib = $state<string | null>(null);
  let libDetail = $state<LibEntry | null>(null);
  const stagedForDetail = $derived(libDetail ? stagedLibDef(libDetail.name) : undefined);
  const libEquipment = [...new Set(LIBRARY.flatMap((e) => e.equipment))].sort();
  const libFiltered = $derived(LIBRARY.filter((e) => {
    const q = libQuery.trim().toLowerCase();
    return (libCat === 'all' || e.category === libCat)
      && (libDiff === 'all' || e.difficulty === libDiff)
      && (libEquip === 'all' || e.equipment.includes(libEquip))
      && (libType === 'all' || e.type === libType)
      && (!q || `${e.name} ${e.category} ${e.muscles.join(' ')} ${e.equipment.join(' ')} ${e.type}`.toLowerCase().includes(q));
  }));
  async function useAsVariant(entry: LibEntry) {
    if (!entry.daily108) return;
    const idx = DAILY_108.findIndex((d) => d.id === entry.daily108!.exerciseId);
    if (idx < 0) return;
    const st = stateById.get(entry.daily108.exerciseId);
    if (st) await persistState({ ...st, variant: entry.daily108.variant });
    // Logging against Daily 108 implies it's part of the plan.
    const dailyProgram = programs.find((x) => x.slug === 'daily-108');
    if (dailyProgram && planEntry(plan, dailyProgram.id)?.role !== 'foundation') {
      const next = isIncluded(plan, dailyProgram.id)
        ? setEntryRole(plan, dailyProgram.id, 'foundation')
        : toggleProgram(plan, dailyProgram);
      if (next) await persistPlan(next);
    }
    libDetail = null;
    pickExercise(idx);
  }
  // Animation files that failed to load (e.g. knee strikes not generated
  // yet) — fall back to the static chibi tile instead of a broken image.
  let failedAnims = $state<string[]>([]);
  let logoReplay = $state(0);
  const logoSrc = $derived(
    motionAllowed ? `${assetUrl('duo-kick-anim.webp')}${logoReplay ? `?r=${logoReplay}` : ''}` : assetUrl('duo-logo.webp')
  );
  function replayLogo() {
    if (motionAllowed) logoReplay += 1;
  }

  let selIdx = $state(0);
  let planTotal = $state(108);
  let selLoad: string = $state('None');
  let setupStage = $state(0);
  let stageCountdown = $state<number | null>(null);
  let stageCountTimer: ReturnType<typeof setInterval> | null = null;
  let prepAction: (() => void) | null = null;
  function cancelStageCountdown(silence = true) {
    if (stageCountTimer) clearInterval(stageCountTimer);
    stageCountTimer = null;
    stageCountdown = null;
    prepAction = null;
    // Cancelling on purpose (toggle off, leaving the screen) silences
    // the sounding beep; the natural finish passes false and plays
    // the start beep after cancelling instead.
    if (silence) stopCountdownSounds();
  }
  /** Every setup Start (staged, single exercise, Les Mills): a beeped
   * 10-second Ready countdown (short beeps 10…1 + long start beep),
   * then the action runs. */
  function startStageCountdown(action?: (() => void) | null) {
    if (stageCountdown !== null) {
      cancelStageCountdown();
      return;
    }
    prepAction = typeof action === 'function' ? action : startExercise;
    stageCountdown = PREP_SEC;
    playCountdownNumber(PREP_SEC);
    stageCountTimer = setInterval(() => {
      if (view !== 'setup' && view !== 'activity') {
        cancelStageCountdown();
        return;
      }
      stageCountdown = (stageCountdown ?? 1) - 1;
      if (stageCountdown <= 0) {
        const a = prepAction ?? startExercise;
        cancelStageCountdown(false);
        playCountdownNumber(0);
        a();
      } else {
        playCountdownNumber(stageCountdown);
      }
    }, 1000);
  }
  let active = $state<Active | null>(null);
  let nowTick = $state(Date.now());
  let correctReps = $state(0);
  let correctSets = $state(1);
  // Stop confirmation for partial / unknown-duration Les Mills sessions.
  let stopInfo = $state<{ positionSec: number; durationSec: number; pct: number | null; hasVideo: boolean } | null>(null);
  // History edit form.
  let editing = $state<SessionRecord | null>(null);
  let showAddActivity = $state(false);
  let editDay = $state('');
  let editStart = $state('');
  let editEnd = $state('');
  let editStatus = $state<SessionStatus>('completed');
  let editNotes = $state('');
  let editReps = $state(0);
  let editSets = $state(1);
  let editVariant = $state('');
  let editMode = $state<TrackingMode>('planned');
  let editPositionSec = $state(0);
  let editContentEndSec = $state('');
  let editError = $state('');

  // Local video (File System Access) + runtime cover image.
  let dirHandle = $state<DirHandleLike | null>(null);
  let mediaLinks = $state<MediaLink[]>([]);
  let showScan = $state(false);
  const sessionFiles = new Map<string, File>();
  let folderState = $state<'none' | 'granted' | 'needs-permission' | 'unsupported'>('none');
  let coverUrl = $state<string | null>(null);
  let videoUrl = $state<string | null>(null);
  let videoMsg = $state('');
  let videoEl: HTMLVideoElement | undefined = $state();
  let videoFileInput: HTMLInputElement | undefined = $state();
  // Immersive Les Mills stage: overlay controls auto-hide while playing.
  let stageEl: HTMLDivElement | undefined = $state();
  let overlayVisible = $state(true);
  let videoTime = $state(0);
  let videoDuration = $state(0);
  let videoMuted = $state(false);
  let hideTimer: ReturnType<typeof setTimeout> | null = null;
  let ignoreVideoEvents = false;

  // Weekly Fit Test + OMAD diet planner.
  let fitCheckIns = $state<FitCheckIn[]>([]);
  let profile = $state<UserProfile | null>(null);
  let profiles = $state<UserProfile[]>([]);
  let sessionKey = $state<string | null>(null);
  let pendingEmail = $state<string | null>(null);
  let authUserId = $state<string | null>(null);
  let remoteName = $state('');
  let remotePatch = $state<Partial<UserProfile>>({});
  let magicLinkSentEmail = $state<string | null>(null);
  let magicLinkFailed = $state(false);
  let attemptedEmail = $state<string | null>(null);
  let confirmDelete = $state(false);
  let syncStatus = $state<SyncStatus>('idle');
  let lastSyncedAt = $state<number | null>(null);
  const syncPill = $derived(syncIndicator({ signedIn: authUserId !== null, status: syncStatus, lastSyncedAt }));
  const gateState = $derived(gateStateFor({
    loaded, hasProfile: profile !== null, authConfirmedNoProfile: pendingEmail !== null,
    linkSent: magicLinkSentEmail !== null, linkFailed: magicLinkFailed, supabaseEnabled
  }));
  let fitSettings = $state<FitSettings>(defaultFitSettings(activeUserId()));
  let dietSettings = $state<DietSettings>(defaultDietSettings(activeUserId()));
  let mealTemplates = $state<MealTemplate[]>(seedMealTemplates(activeUserId()));
  let dietLogs = $state<DietLog[]>([]);
  let weightInput = $state('');
  let weightUnit = $state<'kg' | 'lb'>('lb');
  // My Chibi avatar progression. The selfie blob (if any) lives only in
  // this device's IndexedDB — never exported, uploaded, or shared.
  let avatar = $state<AvatarSettings>(defaultAvatarSettings());
  let avatarSnapshots = $state<AvatarSnapshot[]>([]);
  let avatarPhotoUrl = $state<string | null>(null);
  let avatarPhotoInput: HTMLInputElement | undefined = $state();
  let snapshotNote = $state('');
  let avatarCelebrate = $state(false);
  let avatarShareMsg = $state('');
  let startWeightInput = $state('');
  let goalWeightInput = $state('');
  let avatarCelebrateTimer: ReturnType<typeof setTimeout> | null = null;
  let importInput: HTMLInputElement | undefined = $state();

  let tickTimer: ReturnType<typeof setInterval> | null = null;
  let wakeLock: { release: () => Promise<void> } | null = null;

  const catalog = $derived([...programs, ...futurePrograms()]);
  const routeProgram = $derived(resolveProgram(catalog, programParam));
  const included = $derived(includedPrograms(plan, catalog));
  /** Foundation + current block only — what Today /active train. */
  const current = $derived(currentPrograms(plan, catalog));
  const lesIncluded = $derived(current.some((x) => x.slug === 'les-mills-combat-hybrid'));
  const dailyIncluded = $derived(current.some((x) => x.slug === 'daily-108'));
  const activeBlock = $derived(activeBlockEntry(plan));
  const projected = $derived(projectedBlocks(plan, todayKey));
  const upNext = $derived.by(() => {
    const q = queuedBlockEntries(plan)[0];
    if (!q) return null;
    const prog = catalog.find((x) => x.id === q.programId) ?? null;
    const proj = projected.find((b) => b.entry.programId === q.programId) ?? null;
    return prog ? { prog, entry: q, proj } : null;
  });
  const routeEntry = $derived(routeProgram ? planEntry(plan, routeProgram.id) : null);
  const routeIsCurrent = $derived(!!routeProgram && current.some((x) => x.id === routeProgram.id));
  const dayEntry = $derived(scheduleByDate.get(selectedDate) ?? null);
  const combinedSummary = $derived(
    combinedLoadSummary(current, {
      calendarLabel: dayEntry?.label ?? null,
      calendarIsRest: !!dayEntry?.isRest,
      dailyTargetTotal: DAILY_TARGET_TOTAL
    })
  );
  const totals = $derived(dayTotals(sessions, selectedDate));
  const doneTracks = $derived(completedTrackIds(sessions, selectedDate));
  const partialTracks = $derived(partialTrackSessions(sessions, selectedDate));
  const foundationStart = $derived(plan.entries.find((e) => e.role === 'foundation')?.startDate);
  function summaryFor(date: string) {
    return summarizeDay({
      date, today: todayKey, scheduleDay: scheduleByDate.get(date) ?? null,
      sessions,
      foundationIncluded: dailyIncluded && entryStartedOn(foundationStart, date),
      blockIncluded: lesIncluded
    });
  }
  const selectedSummary = $derived(summaryFor(selectedDate));
  const weekSummaries = $derived(weekDates(weekAnchor).map(summaryFor));
  const monthCells = $derived.by(() => {
    const [y, m] = monthAnchor.split('-').map(Number);
    return monthGrid(y, m).map((row) => row.map((c) => ({ ...c, summary: summaryFor(c.date) })));
  });
  const monthSummaryData = $derived(
    summarizeMonth(monthCells.flat().filter((c) => c.inMonth).map((c) => c.summary), todayKey)
  );
  const stateById = $derived(new Map(exState.map((s) => [s.id, s])));
  const exerciseMeta = $derived<Record<string, ExerciseMeta>>(
    Object.fromEntries(DAILY_108.map((def, i) => {
      const st = stateById.get(def.id);
      const tile = exerciseTile(def.id, st?.variant ?? def.defaultVariant);
      return [def.id, {
        variant: st?.variant ?? def.defaultVariant,
        modeLabel: `Target ${def.target}`,
        artSrc: tile.staticSrc,
        artTint: tile.tint
      }];
    }))
  );
  const dailyComplete = $derived(!dailyIncluded || totals.percent >= 100);
  const lesMillsComplete = $derived(
    !lesIncluded || !dayEntry || dayEntry.isRest || dayEntry.tracks.length === 0 ||
      dayEntry.tracks.every((t) => doneTracks.has(t.id))
  );
  const todayAllDone = $derived(dailyComplete && lesMillsComplete);
  const avatarDisplayBase = $derived(avatar.base === 'photo' ? avatar.chibiBase : avatar.base);
  const sexBase = $derived(sexBaseForProfile(profile, avatarDisplayBase));
  const profileUnits = $derived(resolveUnits(profile?.units));
  const onboardUserIdHint = $derived(
    profiles.length === 0 && (sessions.length || weights.length || fitCheckIns.length || dietLogs.length) ? LOCAL_USER_ID : undefined
  );
  const avatarStage = $derived(clampStage(avatar.stage));
  const avatarStageInfo = $derived(stageInfo(avatarStage));
  const latestWeightKg = $derived(weights[0]?.kg);
  const fitDue = $derived(fitDueInfo(fitCheckIns, todayKey, fitSettings.dueWeekday));
  const fitDueSelected = $derived(fitDueInfo(fitCheckIns, selectedDate, fitSettings.dueWeekday).due);
  const trackTitlesByProgram = $derived.by(() => {
    const lm = programs.find((p) => p.slug === 'les-mills-combat-hybrid');
    if (!lm) return {} as Record<string, readonly string[]>;
    return { [lm.id]: [...new Set(schedule.flatMap((d) => d.tracks.map((t) => t.title)))] };
  });
  const baseline = $derived(baselineCheckIn(fitCheckIns));
  const hasBaseline = $derived(baseline !== null);
  const capability = $derived(capabilityLevel(baseline));
  const latestCheckIn = $derived(
    fitCheckIns.length
      ? [...fitCheckIns].sort((a, b) => b.day.localeCompare(a.day) || b.createdAt - a.createdAt)[0]
      : null
  );
  const directionPrompt = $derived(
    !!latestCheckIn && !latestCheckIn.baseline && fitSettings.directionForId !== latestCheckIn.id
  );
  const effectiveCapability = $derived(
    latestCheckIn && fitSettings.directionForId === latestCheckIn.id
      ? effectiveLevel(capability, fitSettings.direction)
      : capability
  );
  const suggestions = $derived(planSuggestions({
    plan, programs: catalog, level: effectiveCapability,
    readiness: daily108Readiness(baseline),
    prefs: profile ? { goal: profile.goal, activity: profile.activityLevel } : undefined,
    mediaTitles: new Set(mediaLinks.map((l) => l.catalogKey)),
    trackTitlesByProgram
  }));
  const customActives = $derived(
    plan.entries
      .map((e) => programs.find((p) => p.id === e.programId))
      .filter((p): p is Program => !!p && p.kind === 'custom' && !!p.customWorkout)
  );
  const ytIncluded = $derived(
    plan.entries
      .map((e) => programs.find((p) => p.id === e.programId))
      .filter((p): p is Program => !!p && !!youtubeUrlFor(p))
  );
  const fitScoreData = $derived(fitScore(fitCheckIns));
  const dietWeek = $derived(dietAdherence(dietLogs, todayKey, 7));
  const weightSuggestedStage = $derived(suggestStage(avatar.startWeightKg, latestWeightKg, avatar.goalWeightKg));
  /** Weight suggestion nudged by Fit Score (≥65 up a stage, ≤35 down);
   * manual slider override still always wins. */
  const suggestedAvatarStage = $derived(stageWithFitScore(weightSuggestedStage, fitScoreData?.score ?? null));
  const avatarWeightChangeKg = $derived.by(() => {
    const ref = avatar.startWeightKg ?? weights[weights.length - 1]?.kg;
    return ref !== undefined && latestWeightKg !== undefined ? latestWeightKg - ref : null;
  });
  const avatarActiveDays = $derived(activeDayCount(sessions.map((x) => x.day)));
  const avatarStreak = $derived(currentStreak(sessions.map((x) => x.day), todayKey));
  /** Chibi-only tile art (src/lib/tiles.ts): every exercise/variant has
   * a static Lin/Shao pose; loops layer on top and a missing/failed loop
   * falls back to the static chibi — never emoji. */
  function animFor(exerciseId: string | undefined, variant?: string): string | undefined {
    if (!exerciseId) return undefined;
    const form = variant ? splitLoad(variant, variant).form : variant;
    if (exerciseId === 'abs') return absVariantTile(form ?? '').animSrc;
    if (form && LIB_VARIANT_ANIMS[`${exerciseId}:${form}`]) return LIB_VARIANT_ANIMS[`${exerciseId}:${form}`];
    const d = DAILY_108.find((e) => e.id === exerciseId);
    if (!form && d?.anim) return assetUrl(d.anim);
    return exerciseTile(exerciseId, form).animSrc;
  }
  /** Per-stage preview loop when the stage carries an anim asset;
   * falls back to the exercise tile loop when missing/failed. */
  function stageAnimUrl(exerciseId: string | undefined, stage: { anim?: string }): string {
    const fallback = exerciseTile(exerciseId ?? '', '').animSrc ?? '';
    const anim = stage.anim;
    if (!anim) return fallback;
    const src = assetUrl(anim);
    return failedAnims.includes(src) ? fallback : src;
  }

  function markAnimFailed(src: string | undefined) {
    if (src && !failedAnims.includes(src)) failedAnims = [...failedAnims, src];
  }
  const elapsed = $derived(
    active ? active.accumulatedSec + (active.running ? (nowTick - active.runningSince) / 1000 : 0) : 0
  );

  // Cadence position of the live session: reps counted by completed
  // animation loops (Surya: stages + full rounds), gap learned per
  // exercise in ExerciseState.paceGapSec (see logExercise).
  const activeStages = $derived.by(() => {
    const id = active?.exerciseId;
    const d = id ? DAILY_108.find((e) => e.id === id) : undefined;
    return d?.stages?.length ? d.stages : null;
  });
  const cadencePos = $derived.by(() => {
    if (!active || active.kind !== 'daily108' || activeStages) return null;
    const st = active.exerciseId ? stateById.get(active.exerciseId) : undefined;
    return repPosition(elapsed, {
      animSec: animSecFor(active.exerciseId ?? ''),
      gapSec: st?.paceGapSec ?? DEFAULT_GAP_SEC,
      repsPerSet: active.mode === 'planned' ? (active.planReps ?? st?.basisReps ?? 12) : Infinity,
      restSec: SET_REST_SEC
    });
  });
  const stagePos = $derived.by(() => {
    if (!active || !activeStages) return null;
    const st = active.exerciseId ? stateById.get(active.exerciseId) : undefined;
    return stagePosition(elapsed, activeStages.length, DEFAULT_STAGE_SEC, st?.paceGapSec ?? DEFAULT_GAP_SEC);
  });
  const activeStage = $derived(stagePos && activeStages ? activeStages[stagePos.stageIdx] : null);
  const sessionAnim = $derived.by(() => {
    if (!active?.exerciseId) return undefined;
    if (activeStage?.anim) return stageAnimUrl(active.exerciseId, activeStage);
    return animFor(active.exerciseId, active.variant);
  });

  // Practice runs (library entries on the activity screen): the pure
  // practice timer from $lib/focus, counting loops informally.
  const practiceElapsed = $derived(
    activityPractice ? practiceElapsedSec(practiceTimer, nowTick) : 0
  );
  const practiceRemaining = $derived(
    activityPractice ? practiceRemainingSec(practiceTimer, nowTick) : null
  );
  const practiceLoops = $derived(
    activityPractice
      ? repPosition(practiceElapsed, {
          animSec: 2,
          gapSec: DEFAULT_GAP_SEC,
          repsPerSet: Infinity,
          restSec: 0
        }).reps
      : 0
  );
  function startPractice() {
    practiceTimer = setPracticeRunning(practiceTimer, true, Date.now());
    activityPhase = 'session';
  }
  function togglePracticeRun() {
    practiceTimer = togglePractice(practiceTimer, Date.now());
  }
  $effect(() => {
    if (!activityPractice || activityPhase !== 'session') return;
    const res = completePracticeIfDue(practiceTimer, nowTick);
    if (res.justCompleted) practiceTimer = res.timer;
  });

  /** Global units live on the profile; FitTest seg toggles write back here. */
  async function setProfileUnits(u: UnitsPref) {
    if (!profile) return;
    // JSON round-trip: profile is $state (proxies) — IDB structured
    // clone rejects proxy objects (DataCloneError), silently losing saves.
    const next = { ...(JSON.parse(JSON.stringify(profile)) as UserProfile), units: u, updatedAt: Date.now() };
    profile = next;
    await saveUserProfile(next);
    profiles = await loadProfiles();
    if (authUserId) queueSyncPush(authUserId, profile.email || pendingEmail || '');
  }
  function queueSync() {
    if (authUserId && profile?.email) queueSyncPush(authUserId, profile.email);
  }

  /** Explicit remote-sync attempt with retries (Save buttons). */
  function syncNowForFitTest(): Promise<boolean> {
    if (authUserId && profile?.email) return syncNow(authUserId, profile.email);
    return Promise.resolve(false);
  }

  async function load() {
    profiles = await loadProfiles();
    sessionKey = localStorage.getItem(SESSION_KEY);
    profile = findProfileForSession(profiles, sessionKey);
    setActiveUserId(profile?.userId ?? LOCAL_USER_ID);
    const authUser = await waitForAuthUser();
    if (authUser) {
      authUserId = authUser.id;
      if (!profile) {
        // Fresh device: pull synced profile/plan/tracking first —
        // a returning user lands in Today, not onboarding.
        const pulled = await pullSyncDocs(authUser.id, authUser.email, userIdForEmail(authUser.email)).catch(() => null);
        if (pulled) {
          profile = pulled;
          setActiveUserId(pulled.userId);
          sessionKey = sessionKeyFor(pulled);
          localStorage.setItem(SESSION_KEY, sessionKey);
          profiles = await loadProfiles();
          void upsertRemoteDisplayName(authUser.id, pulled.name);
        } else {
          const byEmail = findProfileForSession(profiles, authUser.email);
          if (byEmail) {
            // Signed-in identity matches a local profile: log in as it
            // instead of asking for setup again on this device.
            profile = byEmail;
            setActiveUserId(byEmail.userId);
            sessionKey = sessionKeyFor(byEmail);
            localStorage.setItem(SESSION_KEY, sessionKey);
            void upsertRemoteDisplayName(authUser.id, byEmail.name);
            void upsertRemoteProfile(authUser.id, profileToRemoteRow(byEmail));
            await pullSyncDocs(authUser.id, authUser.email, byEmail.userId).catch(() => null);
          } else {
            pendingEmail = authUser.email;
            const rp = await fetchRemoteProfile(authUser.id).catch(() => null);
            remoteName = rp?.display_name ?? '';
            remotePatch = remoteRowToProfilePatch(rp);
          }
        }
      } else {
        await pullSyncDocs(authUser.id, authUser.email, profile.userId).catch(() => null);
        void upsertRemoteDisplayName(authUser.id, profile.name);
        void upsertRemoteProfile(authUser.id, profileToRemoteRow(profile));
      }
    }
    sessions = (await db.getAll<SessionRecord>('sessions')).filter((r) => !r.userId || r.userId === activeUserId());
    exState = await loadExerciseState();
    weights = (await db.getAll<WeightRecord>('weights')).filter((r) => !r.userId || r.userId === activeUserId()).sort((a, b) => b.day.localeCompare(a.day));
    trackSettings = await db.getAll<TrackSettings>('trackSettings');
    const planState = await loadPlanState();
    programs = planState.programs;
    plan = planState.plan;
    planNameInput = plan.name;
    const avatarRows = await db.getAll<AvatarSettings>('avatarSettings');
    avatar = avatarRows.find((a) => a.id === 'avatar') ?? defaultAvatarSettings();
    avatarSnapshots = (await db.getAll<AvatarSnapshot>('avatarSnapshots'))
      .filter((r) => !r.userId || r.userId === activeUserId())
      .sort((a, b) => b.day.localeCompare(a.day) || b.createdAt - a.createdAt);
    const fitState = await loadFitState();
    fitCheckIns = fitState.checkIns.filter((c) => !c.userId || c.userId === activeUserId());
    fitSettings = fitState.settings;
    const dietState = await loadDietState();
    dietSettings = dietState.settings;
    mealTemplates = dietState.templates;
    dietLogs = dietState.logs.filter((l) => !l.userId || l.userId === activeUserId());
    mediaLinks = await loadMediaLinks().catch(() => []);
    syncAvatarWeightInputs();
    const photo = await loadAvatarPhoto();
    if (avatarPhotoUrl) URL.revokeObjectURL(avatarPhotoUrl);
    avatarPhotoUrl = photo ? URL.createObjectURL(photo) : null;
    await maybeAutoApplyStage(false);
    if (profile && authUserId) queueSyncPush(authUserId, profile.email || pendingEmail || '');
    // Catalog merge is progressive enhancement: TS seed renders now,
    // DB presentation overrides apply when the fetch lands (deriveds
    // re-read defs on the next tick/render anyway).
    void loadDbExercises()
      .then((rows) => { if (rows.length) mergeDbExercises(rows); })
      .catch(() => {});
    loaded = true;
  }

  async function onScanSave(links: MediaLink[], handle: DirHandleLike | null, files: File[]) {
    await saveMediaLinks(links);
    mediaLinks = links;
    for (const f of files) sessionFiles.set(f.name, f);
    if (handle) {
      dirHandle = handle;
      await saveDirHandle('les-mills-combat', handle);
    }
    showScan = false;
  }

  async function onProfileSave(p: UserProfile) {
    const hadProfiles = profiles.length > 0;
    profile = p;
    setActiveUserId(p.userId);
    sessionKey = sessionKeyFor(p);
    localStorage.setItem(SESSION_KEY, sessionKey);
    pendingEmail = null;
    magicLinkSentEmail = null;
    magicLinkFailed = false;
    attemptedEmail = null;
    await saveUserProfile(p);
    profiles = await loadProfiles();
    // First-ever profile on a fresh device: seeded defaults carry
    // the sentinel — re-stamp them to the email-derived id. With
    // existing profiles, records already belong to their owners.
    if (p.userId !== LOCAL_USER_ID && !hadProfiles) {
      await reassignUserId(LOCAL_USER_ID, p.userId);
      await load();
    }
    if (!hadProfiles) showScan = true;
    if (authUserId) {
      void upsertRemoteDisplayName(authUserId, p.name);
      void upsertRemoteProfile(authUserId, profileToRemoteRow(p));
      queueSyncPush(authUserId, p.email);
    }
  }

  async function onNewEmail(email: string): Promise<boolean> {
    // Requesting a link never opens the setup form: success shows
    // the waiting state; failure returns to sign-in (hosted) or to
    // device-local setup (no email service configured).
    attemptedEmail = email;
    magicLinkSentEmail = null;
    magicLinkFailed = false;
    const ok = await requestMagicLink(email);
    if (ok) magicLinkSentEmail = email;
    else magicLinkFailed = true;
    return ok;
  }

  /** Delete account: remote rows + auth user first (needs the
   * live JWT), then every local record, then back to the gate. */
  async function onDeleteAccount() {
    const p = profile;
    if (!p) return;
    if (authUserId) {
      await deleteRemoteUserData(authUserId).catch(() => {});
      await deleteAuthUserViaWorker().catch(() => {});
    }
    await eraseUserData(p.userId).catch(() => {});
    await signOutAuth();
    clearAuthStorage();
    localStorage.removeItem(SESSION_KEY);
    sessionKey = null;
    pendingEmail = null;
    magicLinkSentEmail = null;
    magicLinkFailed = false;
    attemptedEmail = null;
    authUserId = null;
    confirmDelete = false;
    profile = null;
    setActiveUserId(LOCAL_USER_ID);
    await load();
  }

  /** Remove every supabase-js auth key (session + PKCE verifier). */
  function clearAuthStorage() {
    try {
      for (const k of Object.keys(localStorage)) {
        if (/^sb-.*-auth-token/.test(k)) localStorage.removeItem(k);
      }
    } catch { /* storage unavailable — signOut already ran */ }
  }

  async function onLogout() {
    await signOutAuth();
    clearAuthStorage();
    localStorage.removeItem(SESSION_KEY);
    sessionKey = null;
    pendingEmail = null;
    magicLinkSentEmail = null;
    magicLinkFailed = false;
    attemptedEmail = null;
    authUserId = null;
    profile = null;
    setActiveUserId(LOCAL_USER_ID);
    // Hard reload: supabase-js can keep an in-memory session (and a
    // pending refresh) alive after signOut — observed resurrecting
    // the profile seconds later and undoing the logout. A reload
    // guarantees the gate reflects the signed-out storage state.
    window.location.assign('/');
  }

  async function addManualActivity(i: ManualActivityInput) {
    const startTs = new Date(`${i.day}T${i.startTime}:00`).getTime();
    const endTs = i.endTime ? new Date(`${i.day}T${i.endTime}:00`).getTime() : startTs + (i.durationMin ?? 0) * 60000;
    const rec: SessionRecord = {
      id: newId(),
      userId: activeUserId(),
      createdAt: Date.now(),
      updatedAt: Date.now(),
      kind: 'activity',
      day: i.day,
      startTs,
      endTs,
      pauses: [],
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      elapsedSec: Math.max(0, Math.round((endTs - startTs) / 1000)),
      title: i.title,
      status: 'completed',
      variant: i.intensity,
      notes: i.notes || undefined
    };
    await db.put('sessions', rec);
    sessions = [...sessions, rec];
    queueSync();
    showAddActivity = false;
  }

  // ---- My Chibi -------------------------------------------------------
  function kgToInput(kg: number | undefined): string {
    if (kg === undefined) return '';
    return String(Math.round((weightUnit === 'lb' ? kg * 2.20462 : kg) * 10) / 10);
  }
  function inputToKg(v: string): number | undefined {
    const n = parseFloat(v);
    if (!n || n <= 0) return undefined;
    return Math.round((weightUnit === 'lb' ? n * 0.45359237 : n) * 100) / 100;
  }
  function syncAvatarWeightInputs() {
    startWeightInput = kgToInput(avatar.startWeightKg);
    goalWeightInput = kgToInput(avatar.goalWeightKg);
  }
  function setWeightUnit(unit: 'kg' | 'lb') {
    if (unit === weightUnit) return;
    const convert = (v: string) => {
      const n = parseFloat(v);
      if (!n) return v;
      return String(Math.round((unit === 'lb' ? n * 2.20462 : n * 0.45359237) * 10) / 10);
    };
    weightInput = convert(weightInput);
    startWeightInput = convert(startWeightInput);
    goalWeightInput = convert(goalWeightInput);
    weightUnit = unit;
  }
  async function persistAvatar(patch: Partial<AvatarSettings>) {
    avatar = { ...avatar, ...patch, updatedAt: Date.now() };
    await db.put('avatarSettings', avatar);
  }
  function celebrateStageUp(from: number, to: number) {
    if (!motionAllowed || to <= from) return;
    avatarCelebrate = true;
    if (avatarCelebrateTimer) clearTimeout(avatarCelebrateTimer);
    avatarCelebrateTimer = setTimeout(() => (avatarCelebrate = false), 1800);
  }
  async function maybeAutoApplyStage(celebrate = true) {
    if (!avatar.autoApply || avatar.manualOverride) return;
    const suggested = stageWithFitScore(suggestStage(avatar.startWeightKg, weights[0]?.kg, avatar.goalWeightKg), fitScore(fitCheckIns)?.score ?? null);
    if (suggested === null || suggested === clampStage(avatar.stage)) return;
    if (celebrate) celebrateStageUp(clampStage(avatar.stage), suggested);
    await persistAvatar({ stage: suggested });
  }
  async function chooseAvatarBase(base: AvatarBase) {
    if (base === 'photo') {
      await persistAvatar({ base });
      if (!avatarPhotoUrl) avatarPhotoInput?.click();
    } else {
      await persistAvatar({ base, chibiBase: base });
    }
  }
  async function onAvatarPhotoFile(e: Event) {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    await saveAvatarPhoto(file);
    if (avatarPhotoUrl) URL.revokeObjectURL(avatarPhotoUrl);
    avatarPhotoUrl = URL.createObjectURL(file);
    await persistAvatar({ base: 'photo' });
  }
  async function removeAvatarPhoto() {
    await deleteAvatarPhoto();
    if (avatarPhotoUrl) URL.revokeObjectURL(avatarPhotoUrl);
    avatarPhotoUrl = null;
    await persistAvatar({ base: avatar.chibiBase });
  }
  async function setAvatarStage(stage: number) {
    const next = clampStage(stage);
    celebrateStageUp(clampStage(avatar.stage), next);
    // Moving the slider is a manual override — it always wins over
    // the weight-based suggestion until "Use suggested" is tapped.
    await persistAvatar({ stage: next, manualOverride: true });
  }
  async function useSuggestedStage() {
    if (suggestedAvatarStage === null) return;
    celebrateStageUp(clampStage(avatar.stage), suggestedAvatarStage);
    await persistAvatar({ stage: suggestedAvatarStage, manualOverride: false });
  }
  async function saveAvatarWeights() {
    await persistAvatar({
      startWeightKg: inputToKg(startWeightInput),
      goalWeightKg: inputToKg(goalWeightInput)
    });
    await maybeAutoApplyStage();
  }
  async function toggleAvatarAutoApply(e: Event) {
    await persistAvatar({ autoApply: (e.target as HTMLInputElement).checked });
    await maybeAutoApplyStage();
  }
  async function addAvatarSnapshot() {
    const now = Date.now();
    const snap: AvatarSnapshot = {
      id: newId(),
      userId: activeUserId(),
      createdAt: now,
      updatedAt: now,
      day: selectedDate,
      base: avatarDisplayBase,
      stage: avatarStage,
      weightKg: latestWeightKg,
      note: snapshotNote.trim() || undefined
    };
    await db.put('avatarSnapshots', snap);
    avatarSnapshots = [snap, ...avatarSnapshots];
    snapshotNote = '';
  }
  async function deleteAvatarSnapshot(id: string) {
    await db.remove('avatarSnapshots', id);
    avatarSnapshots = avatarSnapshots.filter((x) => x.id !== id);
  }
  function loadCanvasImage(src: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
  }
  /** Share card PNG: chibi + stage + stats + kata branding. The selfie
   * photo is never included. navigator.share when available, else download. */
  async function shareAvatarCard() {
    avatarShareMsg = '';
    try {
      const W = 1080, H = 1350;
      const canvas = document.createElement('canvas');
      canvas.width = W; canvas.height = H;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');
      const grad = ctx.createLinearGradient(0, 0, W, H);
      grad.addColorStop(0, '#f7efe2'); grad.addColorStop(1, '#f0dccd');
      ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(184,91,58,0.16)';
      ctx.beginPath(); ctx.arc(W * 0.88, H * 0.08, 300, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(107,127,92,0.18)';
      ctx.beginPath(); ctx.arc(W * 0.08, H * 0.94, 320, 0, Math.PI * 2); ctx.fill();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#2a2a26';
      ctx.font = '400 84px Georgia, serif';
      ctx.fillText('kata.', W / 2, 130);
      ctx.font = '700 34px ui-monospace, monospace';
      ctx.fillStyle = '#9d4828';
      ctx.fillText('M Y   C H I B I', W / 2, 195);
      const img = await loadCanvasImage(avatarSrc(avatarDisplayBase, avatarStage));
      const ih = 620, iw = (img.width / img.height) * ih;
      ctx.drawImage(img, (W - iw) / 2, 240, iw, ih);
      ctx.fillStyle = '#2a2a26';
      ctx.font = '400 72px Georgia, serif';
      ctx.fillText(`Stage ${avatarStage} · ${avatarStageInfo.name}`, W / 2, 960);
      const stats: string[] = [];
      if (avatarActiveDays > 0) stats.push(`${avatarActiveDays} active day${avatarActiveDays === 1 ? '' : 's'}`);
      if (avatarStreak > 1) stats.push(`${avatarStreak}-day streak`);
      if (avatarWeightChangeKg !== null && Math.abs(avatarWeightChangeKg) >= 0.05) {
        const lb = avatarWeightChangeKg * 2.20462;
        stats.push(`${lb > 0 ? '+' : ''}${lb.toFixed(1)} lb so far`);
      }
      ctx.font = '600 40px system-ui, sans-serif';
      ctx.fillStyle = '#4a4a44';
      if (stats.length) ctx.fillText(stats.join('  ·  '), W / 2, 1040);
      ctx.font = 'italic 400 36px Georgia, serif';
      ctx.fillText('Showing up, one day at a time.', W / 2, 1115);
      const duo = await loadCanvasImage(assetUrl('duo-logo.webp'));
      ctx.drawImage(duo, W / 2 - 90, 1150, 180, 180);
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
      if (!blob) throw new Error('Could not create image');
      const file = new File([blob], `kata-my-chibi-stage-${avatarStage}.png`, { type: 'image/png' });
      const nav = navigator as Navigator & {
        canShare?: (d: { files: File[] }) => boolean;
        share?: (d: { files: File[]; title: string; text: string }) => Promise<void>;
      };
      if (nav.share && nav.canShare?.({ files: [file] })) {
        await nav.share({ files: [file], title: 'My Chibi', text: `Stage ${avatarStage} · ${avatarStageInfo.name} — kata` });
        avatarShareMsg = 'Shared — looking good, warrior.';
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = file.name; a.click();
        URL.revokeObjectURL(url);
        avatarShareMsg = 'Share card downloaded — no selfie in it, just your chibi.';
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      avatarShareMsg = 'Could not make the share card here — try again in a moment.';
    }
  }

  onMount(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    motionAllowed = !motion.matches;
    const onMotionChange = (e: MediaQueryListEvent) => (motionAllowed = !e.matches);
    motion.addEventListener?.('change', onMotionChange);
    load().then(initFolder).catch((e) => (errorMsg = String(e)));
    const unsubSync = subscribeSyncStatus((s) => {
      syncStatus = s;
      if (s === 'synced') lastSyncedAt = Date.now();
    });
    const unsubAuth = subscribeAuthUser((u) => {
      if (loaded && !profile) { void load().catch(() => {}); return; }
      // Cached-profile device signing in mid-tab: arm sync now
      // (load re-pulls and queues the boot push) instead of staying
      // push-less behind a null authUserId until a reload — Save
      // must reach Supabase in this session, not just eventually.
      if (loaded && profile && u && u.id !== authUserId) {
        authUserId = u.id;
        void load().catch(() => {});
      }
    });
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') queueSync();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', queueSync);
    if ('serviceWorker' in navigator) {
      if (import.meta.env.PROD) {
        navigator.serviceWorker.register('/sw.js').catch(() => {
          /* offline shell is best-effort */
        });
      } else {
        // Dev: a registered worker cache-serves unhashed modules and
        // freezes the tab on a stale bundle (HMR can't win). Actively
        // unregister any leftover worker + kata caches so dev stays live.
        navigator.serviceWorker
          .getRegistrations()
          .then((regs) => Promise.all(regs.map((r) => r.unregister())))
          .catch(() => {});
        if (window.caches) {
          caches
            .keys()
            .then((keys) =>
              Promise.all(keys.filter((k) => k.startsWith('kata')).map((k) => caches.delete(k)))
            )
            .catch(() => {});
        }
      }
    }
    return () => {
      unsubSync();
      unsubAuth();
      motion.removeEventListener?.('change', onMotionChange);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', queueSync);
    };
  });

  async function initFolder() {
    if (!supportsDirectoryPicker()) {
      folderState = 'unsupported';
      return;
    }
    const handle = await loadDirHandle<DirHandleLike>('les-mills-combat');
    if (!handle) {
      folderState = 'none';
      return;
    }
    dirHandle = handle;
    if (await ensureReadPermission(handle, false)) {
      folderState = 'granted';
      await loadCover();
    } else {
      folderState = 'needs-permission';
    }
  }

  async function loadCover() {
    if (!dirHandle) return;
    const cover = await readCover(dirHandle);
    if (cover) {
      if (coverUrl) URL.revokeObjectURL(coverUrl);
      coverUrl = URL.createObjectURL(cover);
    }
  }

  async function grantFolder() {
    try {
      const handle = await pickDirectory();
      dirHandle = handle;
      await saveDirHandle('les-mills-combat', handle);
      folderState = 'granted';
      videoMsg = '';
      await loadCover();
      if (active?.kind === 'lesmills' && active.track) await loadTrackVideo(active.track);
    } catch {
      /* user cancelled the picker */
    }
  }

  async function reconnectFolder() {
    if (!dirHandle) return grantFolder();
    if (await ensureReadPermission(dirHandle, true)) {
      folderState = 'granted';
      await loadCover();
      if (active?.kind === 'lesmills' && active.track) await loadTrackVideo(active.track);
    }
  }

  async function loadTrackVideo(track: Track) {
    clearVideo();
    if (track.id.startsWith('yt-') && !mediaLinks.some((l) => l.catalogKey === track.title)) {
      videoMsg = '';
      return;
    }
    const wanted = mediaLinks.find((l) => l.catalogKey === track.title)?.fileName ?? track.videoFile;
    const sessionFile = sessionFiles.get(track.videoFile) ?? (wanted ? sessionFiles.get(wanted) : undefined);
    if (sessionFile) {
      videoMsg = '';
      videoUrl = URL.createObjectURL(sessionFile);
      return;
    }
    if (!dirHandle) {
      videoMsg = 'Grant the Les Mills Combat folder to play video here, or pick the file.';
      return;
    }
    if (!(await ensureReadPermission(dirHandle, true))) {
      folderState = 'needs-permission';
      videoMsg = 'Folder permission needed to play video.';
      return;
    }
    folderState = 'granted';
    const file = await readFile(dirHandle, wanted);
    if (!file) {
      videoMsg = `Not found in granted folder: ${wanted}`;
      return;
    }
    videoMsg = '';
    videoUrl = URL.createObjectURL(file);
  }

  function clearVideo() {
    // Pausing/removing the element fires pause events; they must not tag
    // a session pause (teardown is not a user pause).
    ignoreVideoEvents = true;
    if (videoEl) videoEl.pause();
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    videoUrl = null;
    videoTime = 0;
    videoDuration = 0;
    setTimeout(() => (ignoreVideoEvents = false), 0);
  }

  function onPickVideoFile(e: Event) {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    if (file) {
      clearVideo();
      videoMsg = '';
      videoUrl = URL.createObjectURL(file);
    }
    input.value = '';
  }

  // Single source of truth for play/pause: setRunning() is idempotent, so
  // video play/pause events echoing a programmatic toggle are no-ops and
  // pause intervals are recorded exactly once, whichever control was used.
  function setRunning(next: boolean, syncVideo = true) {
    if (!active || active.running === next) return;
    const now = Date.now();
    if (next) {
      active.pauses = active.pauses.map((p) => (p.endTs === null ? { ...p, endTs: now } : p));
      active.runningSince = now;
      active.running = true;
    } else {
      active.accumulatedSec += (now - active.runningSince) / 1000;
      active.pauses = [...active.pauses, { startTs: now, endTs: null }];
      active.running = false;
    }
    nowTick = now;
    if (syncVideo && videoEl) {
      if (next) attemptVideoPlay();
      else if (!videoEl.paused) videoEl.pause();
    }
    if (next) armOverlayHide();
    else showOverlay(false);
  }

  function attemptVideoPlay() {
    if (!videoEl) return;
    videoEl.play().catch(() => {
      // Autoplay blocked: session must not run while video is paused.
      showOverlay(false);
      setRunning(false, false);
    });
  }

  function togglePlay() {
    if (!active) return;
    if (videoEl?.ended && !active.running) videoEl.currentTime = 0;
    setRunning(!active.running);
  }

  function onVideoPause() {
    if (ignoreVideoEvents || active?.kind !== 'lesmills') return;
    setRunning(false, false);
  }
  function onVideoPlay() {
    if (ignoreVideoEvents || active?.kind !== 'lesmills') return;
    setRunning(true, false);
  }
  function onVideoEnded() {
    if (ignoreVideoEvents || active?.kind !== 'lesmills') return;
    setRunning(false, false);
    showOverlay(false);
  }
  function onVideoMeta() {
    if (!videoEl) return;
    videoDuration = Number.isFinite(videoEl.duration) ? videoEl.duration : 0;
    if (active?.seekToSec && active.seekToSec > 0) {
      videoEl.currentTime = Math.min(active.seekToSec, videoDuration || active.seekToSec);
      active.seekToSec = undefined;
    }
    videoTime = videoEl.currentTime;
    if (active?.running) attemptVideoPlay();
  }

  function showOverlay(autoHide = true) {
    overlayVisible = true;
    if (autoHide) armOverlayHide();
    else if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }
  }
  function armOverlayHide() {
    if (hideTimer) clearTimeout(hideTimer);
    hideTimer = null;
    // Vanish ~2.5s into playback; never hide while paused.
    if (active?.kind === 'lesmills' && active.running) {
      hideTimer = setTimeout(() => {
        if (active?.running) overlayVisible = false;
      }, 2500);
    }
  }
  function onStageTap(e: MouseEvent) {
    // Buttons/inputs handle themselves (they stopPropagation); a tap on the
    // video surface only toggles the overlay.
    if ((e.target as HTMLElement).closest('button, input, a')) return;
    if (!overlayVisible) showOverlay(true);
    else if (active?.running) { overlayVisible = false; if (hideTimer) clearTimeout(hideTimer); }
    // Paused: overlay stays (spec) — use the center button to resume.
  }
  function onStageActivity() {
    if (active?.kind !== 'lesmills') return;
    if (!overlayVisible) showOverlay(true);
    else armOverlayHide();
  }
  function onStageKey(e: KeyboardEvent) {
    if ((e.target as HTMLElement).closest('button, input, a')) return;
    if (e.code === 'Space' || e.key === 'k' || e.key === 'K') {
      e.preventDefault();
      togglePlay();
    } else if (e.key === 'f' || e.key === 'F') {
      e.preventDefault();
      void toggleFullscreen();
    } else if (e.key === 'm' || e.key === 'M') {
      videoMuted = !videoMuted;
      if (videoEl) videoEl.muted = videoMuted;
    }
  }
  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await stageEl?.requestFullscreen();
    } catch { /* fullscreen is best-effort */ }
    showOverlay(true);
  }
  function onSeek(e: Event) {
    const v = Number((e.target as HTMLInputElement).value);
    if (videoEl && Number.isFinite(v)) {
      videoEl.currentTime = v;
      videoTime = v;
    }
    armOverlayHide();
  }

  function goPath(path: string) {
    overlay = null;
    if (typeof location !== 'undefined' && location.pathname !== path) void goto(path);
  }
  function go(v: View) {
    if (v === 'setup' || v === 'session' || v === 'correct' || v === 'stopconfirm' || v === 'edit') { overlay = v; return; }
    if (v === 'lm') return goPath(activeProgramPath('les-mills-combat-hybrid'));
    if (v === 'daily') return goPath(activeProgramPath('daily-108'));
    if (v === 'activeProgram' || v === 'program' || v === 'redirect' || v === 'notfound') return goPath(ROUTE_PATHS.active);
    goPath(ROUTE_PATHS[v]);
  }

  // ---- Plan builder ---------------------------------------------------
  async function persistPlan(next: Plan) {
    // Deep-clone: plan entries may carry $state proxies from toggle
    // helpers, which structured clone into IDB rejects.
    const plain = JSON.parse(JSON.stringify(next)) as Plan;
    plan = plain;
    planNameInput = plain.name;
    await db.put('plans', { ...plain, programIds: [...plain.programIds] });
    queueSync();
  }
  async function onFitChange(checkIns: FitCheckIn[], settings: FitSettings, saved?: FitCheckIn) {
    fitCheckIns = checkIns;
    fitSettings = settings;
    // A fit-test weight entry also feeds the weight log / My Chibi.
    if (saved?.values.weightKg) {
      const record: WeightRecord = {
        id: newId(), userId: activeUserId(), createdAt: Date.now(), updatedAt: Date.now(),
        day: saved.day, kg: saved.values.weightKg
      };
      await db.put('weights', record);
      weights = [record, ...weights].sort((a, b) => b.day.localeCompare(a.day));
      await maybeAutoApplyStage();
    }
    queueSync();
  }
  function onDietChange(settings: DietSettings, templates: MealTemplate[], logs: DietLog[]) {
    dietSettings = settings;
    mealTemplates = templates;
    dietLogs = logs;
  }
  async function togglePlanProgram(program: Program) {
    const next = toggleProgram(plan, program);
    if (!next) {
      planMsg = 'Your plan needs at least one foundation program.';
      return;
    }
    const entry = planEntry(next, program.id);
    planMsg = entry
      ? entry.role === 'foundation'
        ? `${program.name} is now foundation in ${next.name}.`
        : entry.status === 'queued'
          ? `${program.name} queued as a ${entry.durationDays}-day block${program.status === 'coming-soon' ? ' (needs import before it can be tracked)' : ''}.`
          : `${program.name} is the current block in ${next.name}.`
      : `${program.name} removed from ${next.name} — its logged data is kept.`;
    await persistPlan(next);
  }
  let externalYt = $state<{ slug: string; url: string; expectedSec: number } | null>(null);
  function linkedYoutubeFile(p: Program) {
    return mediaLinks.find((l) => l.catalogKey === p.name);
  }
  function startYoutube(program: Program) {
    const url = youtubeUrlFor(program);
    if (!url) return;
    const linked = linkedYoutubeFile(program);
    const track = youtubeTrackFor(program.slug, program.name, linked?.fileName ?? '');
    const from = window.location.pathname;
    if (linked) {
      externalYt = null;
      startLesMills(track, undefined, false, from);
      return;
    }
    externalYt = { slug: program.slug, url, expectedSec: youtubeMinutesFor(program) * 60 };
    startLesMills(track, undefined, false, from);
    window.open(url, '_blank', 'noopener');
  }
  $effect(() => {
    if (!externalYt || !active || active.kind !== 'lesmills' || !active.running || view !== 'session') return;
    const elapsed = active.accumulatedSec + (nowTick - active.runningSince) / 1000;
    if (elapsed >= externalYt.expectedSec) {
      const expected = externalYt.expectedSec;
      externalYt = null;
      void finalizeLesMills('completed', Math.round(elapsed), expected, 100);
    }
  });
  $effect(() => {
    if (!externalYt) return;
    const bump = () => { nowTick = Date.now(); };
    document.addEventListener('visibilitychange', bump);
    window.addEventListener('focus', bump);
    return () => {
      document.removeEventListener('visibilitychange', bump);
      window.removeEventListener('focus', bump);
    };
  });
  async function setDirection(direction: PlanDirection) {
    if (!latestCheckIn) return;
    planMsg = direction === 'up'
      ? 'Stepping up — suggestions now target the next level.'
      : direction === 'down'
        ? 'Stepping back — gentler suggestions from now on.'
        : 'Continuing at this level.';
    await onFitChange(fitCheckIns, { ...fitSettings, direction, directionForId: latestCheckIn.id }, latestCheckIn);
  }
  async function addSuggestion(program: Program) {
    const next = addSuggestedProgram(plan, program, todayKey);
    const entry = planEntry(next, program.id);
    planMsg = entry?.status === 'queued'
      ? `${program.name} queued — it starts when the current block finishes.`
      : `${program.name} added to your plan, starting today.`;
    await persistPlan(next);
  }
  async function movePlanProgram(programId: string, delta: -1 | 1) {
    const next = moveProgram(plan, programId, delta);
    if (next) await persistPlan(next);
  }
  async function changeEntryRole(program: Program, role: 'foundation' | 'block') {
    const next = setEntryRole(plan, program.id, role);
    if (!next) { planMsg = 'Your plan needs at least one foundation program.'; return; }
    planMsg = role === 'foundation' ? `${program.name} is now always-on foundation.` : `${program.name} moved to the block queue.`;
    await persistPlan(next);
  }
  async function changeBlockDuration(program: Program, value: string) {
    const next = setBlockDuration(plan, program.id, Number(value));
    if (next) { planMsg = `${program.name} block set to ${planEntry(next, program.id)?.durationDays} days — queued dates re-chained.`; await persistPlan(next); }
  }
  async function changeBlockStart(program: Program, value: string) {
    const next = setBlockStart(plan, program.id, value);
    if (next) await persistPlan(next);
  }
  async function completeBlockAndAdvance() {
    if (!activeBlock) return;
    const prog = catalog.find((x) => x.id === activeBlock.programId);
    const nextName = upNext?.prog.name;
    if (!confirm(`Complete the ${prog?.name ?? 'current'} block${nextName ? ` and advance to ${nextName}` : ''}? Logged sessions and history are kept — nothing is deleted.`)) return;
    const next = advanceBlock(plan, todayKey);
    if (!next) return;
    planMsg = nextName ? `Block complete ${nextName} is now the current block.` : 'Block complete Foundation continues; queue the next block anytime.';
    await persistPlan(next);
  }
  async function reactivate(program: Program) {
    const next = reactivateBlock(plan, program.id, todayKey);
    if (next) { planMsg = `${program.name} is the current block again.`; await persistPlan(next); }
  }
  function entryDates(entry: { programId: string; startDate?: string; durationDays?: number; status?: string }): string {
    const proj = projected.find((b) => b.entry.programId === entry.programId);
    if (proj?.startDate && proj.endDate) return `${proj.projected ? 'projected ' : ''}${formatDay(proj.startDate)} – ${formatDay(proj.endDate)}`;
    if (entry.startDate && entry.durationDays) return `${formatDay(entry.startDate)} – ${formatDay(blockEndDate(entry.startDate, entry.durationDays))}`;
    return '';
  }
  async function savePlanName() {
    const next = renamePlan(plan, planNameInput);
    planMsg = `Plan renamed to ${next.name}.`;
    await persistPlan(next);
  }

  function shiftDay(n: number) {
    selectedDate = shiftDateKey(selectedDate, n);
  }

  async function persistState(s: ExerciseState) {
    s.updatedAt = Date.now();
    await db.put('exerciseState', { ...s });
    exState = exState.map((x) => (x.id === s.id ? { ...s } : x));
  }

  function startTicker() {
    stopTicker();
    nowTick = Date.now();
    tickTimer = setInterval(() => (nowTick = Date.now()), 500);
    // Keep the screen awake during a session / Focus mode where supported.
    if (!wakeLock) {
      const nav = navigator as Navigator & { wakeLock?: { request: (t: string) => Promise<{ release: () => Promise<void> }> } };
      nav.wakeLock?.request('screen').then((w) => (wakeLock = w)).catch(() => {});
    }
  }

  function stopTicker() {
    if (tickTimer) clearInterval(tickTimer);
    tickTimer = null;
    wakeLock?.release().catch(() => {});
    wakeLock = null;
  }

  function beginActive(a: Active) {
    active = a;
    if (routeView === 'activity') activityPhase = 'session';
    else overlay = 'session';
    startTicker();
  }

  function learnedContentEnd(track: Track): number | undefined {
    const key = track.videoFile || track.title;
    return trackSettings.find((s) => s.id === key)?.contentEndSec ?? track.contentEndSec;
  }

  function startLesMills(track: Track, resume?: SessionRecord, restart = false, fromPath = '/active/les-mills-combat-hybrid') {
    returnPath = fromPath;
    const now = Date.now();
    const resuming = resume && !restart;
    beginActive({
      kind: 'lesmills',
      title: track.title,
      day: resume?.day ?? selectedDate,
      startTs: resuming ? resume.startTs : now,
      endTs: null,
      pauses: resuming ? resume.pauses.map((x) => ({ ...x, endTs: x.endTs ?? x.startTs })) : [],
      running: true,
      runningSince: now,
      accumulatedSec: resuming ? resume.elapsedSec : 0,
      track,
      resumeSessionId: resume?.id,
      resumeCreatedAt: resume?.createdAt,
      seekToSec: resuming ? (resume.videoPositionSec ?? 0) : 0,
      notes: resume?.notes
    });
    overlayVisible = true;
    videoTime = resuming ? (resume.videoPositionSec ?? 0) : 0;
    videoDuration = resume?.videoDurationSec ?? 0;
    void loadTrackVideo(track);
  }

  /** Persist a learned content end for this workout (trainer tail start). */
  async function learnContentEnd(track: Track, contentEndSec: number) {
    if (!Number.isFinite(contentEndSec) || contentEndSec <= 0) return;
    const key = track.videoFile || track.title;
    const now = Date.now();
    const existing = trackSettings.find((s) => s.id === key);
    const record: TrackSettings = {
      id: key,
      userId: activeUserId(),
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      title: track.title,
      videoFile: track.videoFile || undefined,
      contentEndSec: Math.round(contentEndSec)
    };
    await db.put('trackSettings', record);
    trackSettings = existing
      ? trackSettings.map((s) => (s.id === key ? record : s))
      : [...trackSettings, record];
  }

  /** Load an exercise's remembered defaults into the setup panel vars. */
  function prepareExercise(i: number) {
    selIdx = i;
    const def = DAILY_108[i];
    const st = stateById.get(def.id);
    const done = dayTotals(sessions, selectedDate).perExercise[def.id] ?? 0;
    planTotal = Math.max(1, def.target - done);
    selLoad = splitLoad(st?.variant, def.defaultVariant).load;
    if (pendingCustom && pendingCustom.exerciseId === def.id) {
      planTotal = Math.max(1, pendingCustom.total);
      if (pendingCustom.variant) void setVariant(pendingCustom.variant);
      pendingCustom = null;
    }
    setupStage = 0;
  }

  function pickExercise(i: number, fromPath = '/active/daily-108') {
    returnPath = fromPath;
    goPath(activityPath({ date: selectedDate, exerciseId: DAILY_108[i].id, from: fromPath }));
  }

  function exerciseFromDay(i: number, fromPath: string) {
    pickExercise(i, fromPath);
  }
  function trackFromDay(ts: BlockTrackSummary, action: 'start' | 'resume' | 'restart' | 'complete', fromPath: string) {
    if (action === 'complete' && ts.partialSession) { void markTrackComplete(ts.partialSession, ts.track); return; }
    // Activity screen owns starting/resuming; fromPath is where Back
    // and Discard land. From the activity ready panel itself, start
    // in place (phase flips to the session, no navigation).
    if (routeView === 'activity') {
      if (action === 'resume' && ts.partialSession) startLesMills(ts.track, ts.partialSession, false, fromPath);
      else if (action === 'restart' && ts.partialSession) startLesMills(ts.track, ts.partialSession, true, fromPath);
      else startLesMills(ts.track, undefined, false, fromPath);
      return;
    }
    goPath(activityPath({ date: selectedDate, trackId: ts.track.id, from: fromPath }));
  }
  function openPlanDay(date: string) {
    selectedDate = date;
    weekAnchor = date;
    monthAnchor = date.slice(0, 7);
  }
  function shiftWeekView(n: number) {
    openPlanDay(shiftDateKey(selectedDate, n * 7));
  }
  function shiftMonthView(n: number) {
    const target = shiftMonthKey(monthAnchor, n);
    const [y, m] = target.split('-').map(Number);
    const day = Math.min(Number(selectedDate.slice(8)), new Date(y, m, 0).getDate());
    openPlanDay(`${target}-${String(day).padStart(2, '0')}`);
  }

  async function setVariant(v: string) {
    const st = stateById.get(DAILY_108[selIdx].id);
    if (st) await persistState({ ...st, variant: composeLoad(v, selLoad) });
  }

  async function setLoad(load: string) {
    selLoad = load;
    const def = DAILY_108[selIdx];
    const st = stateById.get(def.id);
    await setVariant(splitLoad(st?.variant, def.defaultVariant).form);
  }

  /** One bout = one set: Start begins it, Stop ends it; the logged
   * count is that set's repetitions. No planned set split — the
   * target is a total the bouts add up to. */
  function beginBout(exerciseId: string, title: string, variant: string, targetReps: number) {
    const now = Date.now();
    beginActive({
      kind: 'daily108',
      title,
      day: selectedDate,
      startTs: now,
      endTs: null,
      pauses: [],
      running: true,
      runningSince: now,
      accumulatedSec: 0,
      exerciseId,
      mode: 'open',
      variant,
      targetReps,
      tapped: 0
    });
  }

  function startExercise() {
    const def = DAILY_108[selIdx];
    const st = stateById.get(def.id);
    const variant = def.id === 'surya-namaskar' ? '' : (st?.variant ?? def.defaultVariant);
    beginBout(def.id, def.name, variant, planTotal);
  }

  function pauseResume() {
    if (active) setRunning(!active.running);
  }

  function finishActive(): { record: Omit<SessionRecord, 'id' | 'createdAt' | 'updatedAt'> } | null {
    if (!active) return null;
    const now = Date.now();
    const elapsedSec = active.accumulatedSec + (active.running ? (now - active.runningSince) / 1000 : 0);
    const pauses = active.pauses.map((p) => (p.endTs === null ? { ...p, endTs: now } : p));
    return {
      record: {
        userId: activeUserId(),
        kind: active.kind,
        day: active.day,
        startTs: active.startTs,
        endTs: now,
        pauses,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        elapsedSec: Math.round(elapsedSec),
        title: active.title
      }
    };
  }

  async function saveSession(
    partial: Omit<SessionRecord, 'id' | 'createdAt' | 'updatedAt'>,
    existing?: { id: string; createdAt: number }
  ) {
    const now = Date.now();
    const record: SessionRecord = existing
      ? { ...partial, id: existing.id, createdAt: existing.createdAt, updatedAt: now }
      : { ...partial, id: newId(), createdAt: now, updatedAt: now };
    await db.put('sessions', record);
    sessions = existing
      ? sessions.map((s) => (s.id === record.id ? record : s))
      : [...sessions, record];
    queueSync();
    return record;
  }

  /** Stop & log: classify by video position. Completed (>= learned
   * content end or >=95%) logs directly; partial / unknown asks first. */
  function stopLesMills() {
    if (!active?.track) return;
    const hasVideo = !!videoUrl;
    const positionSec = hasVideo ? (videoEl?.currentTime ?? videoTime) : (active.seekToSec ?? videoTime);
    const durationSec = hasVideo ? (videoEl && Number.isFinite(videoEl.duration) ? videoEl.duration : videoDuration) : videoDuration;
    const cls = classifyVideoCompletion(positionSec, durationSec, learnedContentEnd(active.track));
    if (hasVideo && cls.status === 'completed') {
      void finalizeLesMills('completed', positionSec, durationSec, cls.completionPct);
      return;
    }
    // Pause clock + video while deciding; nothing is logged yet.
    setRunning(false);
    stopInfo = { positionSec, durationSec, pct: cls.completionPct, hasVideo };
    overlay = 'stopconfirm';
  }

  async function finalizeLesMills(
    status: SessionStatus,
    positionSec: number,
    durationSec: number,
    pct: number | null,
    learnEnd = false
  ) {
    if (!active?.track) return;
    externalYt = null;
    if (hideTimer) clearTimeout(hideTimer);
    const track = active.track;
    const fin = finishActive();
    if (!fin) return;
    stopTicker();
    clearVideo();
    await saveSession(
      {
        ...fin.record,
        status,
        notes: active.notes,
        trackId: track.id,
        videoFile: track.videoFile,
        videoPositionSec: Math.round(positionSec),
        videoDurationSec: durationSec > 0 ? Math.round(durationSec) : undefined,
        completionPct: pct !== null ? Math.round(pct) : undefined
      },
      active.resumeSessionId
        ? { id: active.resumeSessionId, createdAt: active.resumeCreatedAt ?? fin.record.startTs }
        : undefined
    );
    // "Mark complete anyway" before the threshold teaches kata where the
    // workout content actually ends for this video.
    if (learnEnd && status === 'completed' && positionSec > 0) {
      await learnContentEnd(track, positionSec);
    }
    stopInfo = null;
    active = null;
    goPath(returnPath);
  }

  function confirmStop(choice: 'partial' | 'complete' | 'discard' | 'continue') {
    if (!active?.track || !stopInfo) return;
    if (choice === 'discard') {
      stopInfo = null;
      discard();
      return;
    }
    if (choice === 'continue') {
      stopInfo = null;
      overlay = 'session';
      startTicker();
      setRunning(true);
      return;
    }
    const { positionSec, durationSec, pct, hasVideo } = stopInfo;
    if (choice === 'partial') {
      void finalizeLesMills('partial', positionSec, durationSec, pct);
    } else {
      // Mark complete anyway: learn content end when stopped early on video.
      const cls = classifyVideoCompletion(positionSec, durationSec, learnedContentEnd(active.track));
      void finalizeLesMills('completed', positionSec, durationSec, pct, hasVideo && cls.status === 'partial');
    }
  }

  /** Override a partial session to completed from the track list. */
  async function markTrackComplete(session: SessionRecord, track: Track) {
    const updated: SessionRecord = { ...session, status: 'completed', updatedAt: Date.now() };
    await db.put('sessions', updated);
    sessions = sessions.map((s) => (s.id === updated.id ? updated : s));
    if (session.videoPositionSec && session.videoPositionSec > 0) {
      await learnContentEnd(track, session.videoPositionSec);
    }
  }

  let stopCountedReps = $state(0);

  function stopExercise() {
    if (!active) return;
    const elapsedSec =
      active.accumulatedSec + (active.running ? (Date.now() - active.runningSince) / 1000 : 0);
    stopTicker();
    active.endTs = Date.now();
    const st = active.exerciseId ? stateById.get(active.exerciseId) : undefined;
    const gap = st?.paceGapSec ?? DEFAULT_GAP_SEC;
    if (activeStages) {
      stopCountedReps = stagePosition(elapsedSec, activeStages.length, DEFAULT_STAGE_SEC, gap).cycles;
      correctSets = 1;
    } else {
      const pos = repPosition(elapsedSec, {
        animSec: animSecFor(active.exerciseId ?? ''),
        gapSec: gap,
        repsPerSet: active.mode === 'planned' ? (active.planReps ?? 12) : Infinity,
        restSec: SET_REST_SEC
      });
      stopCountedReps = pos.reps;
      correctSets =
        active.mode === 'planned'
          ? Math.max(1, Math.ceil(pos.reps / (active.planReps ?? 12)))
          : 1;
    }
    correctReps = stopCountedReps;
    overlay = 'correct';
  }

  async function logExercise(repeat = false) {
    if (!active || active.kind !== 'daily108') return;
    const fin = finishActive();
    if (!fin) return;
    const mode = active.mode ?? 'planned';
    const bout = {
      exerciseId: active.exerciseId,
      title: active.title,
      variant: active.variant,
      targetReps: active.targetReps
    };
    const doneBefore = totals.perExercise[bout.exerciseId ?? ''] ?? 0;
    const dayTarget = activeDef?.target ?? 108;
    await saveSession({
      ...fin.record,
      status: 'completed',
      exerciseId: bout.exerciseId,
      mode,
      variant: bout.variant,
      plannedSets: mode === 'planned' ? active.planSets : undefined,
      plannedReps: mode === 'planned' ? active.planReps : undefined,
      targetReps: bout.targetReps,
      actualSets: correctSets,
      actualReps: correctReps
    });
    // Correction becomes the new basis, and recalibrates the loop
    // cadence: counted loops vs actual reps rescales the learned gap.
    const basis = basisFromCorrection(mode, correctReps, correctSets);
    const st = active.exerciseId ? stateById.get(active.exerciseId) : undefined;
    if (st) {
      const paceGapSec = nextGapSec(
        st.paceGapSec ?? DEFAULT_GAP_SEC,
        stopCountedReps,
        correctReps
      );
      await persistState({ ...st, ...(basis ?? {}), paceGapSec });
    }
    active = null;
    if (repeat && bout.exerciseId) {
      const remaining = Math.max(1, dayTarget - (doneBefore + correctReps));
      overlay = null; // Repeat does not navigate — clear the correction sheet
      beginBout(bout.exerciseId, bout.title, bout.variant ?? '', remaining);
    } else {
      goPath(returnPath);
    }
  }

  function discard() {
    externalYt = null;
    if (hideTimer) clearTimeout(hideTimer);
    stopTicker();
    clearVideo();
    active = null;
    goPath(returnPath);
  }

  async function deleteSession(id: string) {
    if (!confirm('Delete this session? This cannot be undone.')) return;
    await db.remove('sessions', id);
    sessions = sessions.filter((s) => s.id !== id);
  }

  function toLocalInput(ts: number): string {
    const d = new Date(ts);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function startEdit(s: SessionRecord) {
    editing = s;
    editDay = s.day;
    editStart = toLocalInput(s.startTs);
    editEnd = toLocalInput(s.endTs);
    editStatus = sessionStatus(s);
    editNotes = s.notes ?? '';
    editReps = s.actualReps ?? 0;
    editSets = s.actualSets ?? 1;
    editVariant = s.variant ?? '';
    editMode = s.mode ?? 'planned';
    editPositionSec = s.videoPositionSec ?? 0;
    const key = s.videoFile || s.title;
    const learned = trackSettings.find((x) => x.id === key)?.contentEndSec;
    editContentEndSec = learned !== undefined ? String(learned) : '';
    editError = '';
    overlay = 'edit';
  }

  async function saveEdit() {
    if (!editing) return;
    const startTs = new Date(editStart).getTime();
    const endTs = new Date(editEnd).getTime();
    if (!editDay || !Number.isFinite(startTs) || !Number.isFinite(endTs)) {
      editError = 'Day, start and end are required.';
      return;
    }
    if (endTs <= startTs) {
      editError = 'End must be after start.';
      return;
    }
    if (editing.kind === 'daily108' && (editReps < 0 || editSets < 0)) {
      editError = 'Reps and sets cannot be negative.';
      return;
    }
    const pauseSec = editing.pauses.reduce(
      (a, x) => a + Math.max(0, ((x.endTs ?? x.startTs) - x.startTs) / 1000),
      0
    );
    const updated: SessionRecord = {
      ...editing,
      day: editDay,
      startTs,
      endTs,
      elapsedSec: Math.max(0, Math.round((endTs - startTs) / 1000 - pauseSec)),
      status: editStatus,
      notes: editNotes.trim() || undefined,
      updatedAt: Date.now()
    };
    if (editing.kind === 'daily108') {
      updated.actualReps = Math.round(editReps);
      updated.actualSets = Math.round(editSets);
      updated.variant = editVariant || editing.variant;
      updated.mode = editMode;
    } else {
      updated.videoPositionSec = Math.max(0, Math.round(editPositionSec));
      if (editing.videoDurationSec) {
        updated.completionPct = Math.round(
          Math.min(100, (updated.videoPositionSec / editing.videoDurationSec) * 100)
        );
      }
      // Learned content end: set, adjust, or clear (empty = cleared).
      const key = editing.videoFile || editing.title;
      const existing = trackSettings.find((x) => x.id === key);
      const parsed = editContentEndSec.trim() === '' ? null : Number(editContentEndSec);
      if (parsed !== null && (!Number.isFinite(parsed) || parsed <= 0)) {
        editError = 'Content end must be a positive number of seconds, or empty to clear.';
        return;
      }
      if (parsed === null && existing) {
        await db.remove('trackSettings', key);
        trackSettings = trackSettings.filter((x) => x.id !== key);
      } else if (parsed !== null) {
        const now = Date.now();
        const record: TrackSettings = {
          id: key,
          userId: activeUserId(),
          createdAt: existing?.createdAt ?? now,
          updatedAt: now,
          title: editing.title,
          videoFile: editing.videoFile,
          contentEndSec: Math.round(parsed)
        };
        await db.put('trackSettings', record);
        trackSettings = existing
          ? trackSettings.map((x) => (x.id === key ? record : x))
          : [...trackSettings, record];
      }
    }
    await db.put('sessions', updated);
    sessions = sessions.map((s) => (s.id === updated.id ? updated : s));
    editing = null;
    go('progress');
  }

  async function addWeight() {
    const v = parseFloat(weightInput);
    if (!v || v <= 0) return;
    const kg = weightUnit === 'lb' ? v * 0.45359237 : v;
    const now = Date.now();
    const record: WeightRecord = {
      id: newId(),
      userId: activeUserId(),
      createdAt: now,
      updatedAt: now,
      day: selectedDate,
      kg: Math.round(kg * 100) / 100
    };
    await db.put('weights', record);
    weights = [record, ...weights].sort((a, b) => b.day.localeCompare(a.day));
    weightInput = '';
    await maybeAutoApplyStage();
  }

  async function exportData() {
    const data = await exportAll();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kata-export-${dateKey(new Date())}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function onImportFile(e: Event) {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (!confirm('Import replaces all local kata data. Continue?')) return;
      await importAll(data, activeUserId());
      await load();
      errorMsg = '';
      go('today');
    } catch (err) {
      errorMsg = err instanceof Error ? err.message : String(err);
    } finally {
      input.value = '';
    }
  }

  async function resetData() {
    if (!confirm('Delete all profiles, sessions, weights, check-ins, diet logs, exercise settings, My Chibi snapshots and photos on this device? Export first if unsure.')) return;
    await resetAll();
    await load();
    go('today');
  }

  function sessionLine(s: SessionRecord): string {
    const when = `${formatClock(s.startTs)}–${formatClock(s.endTs)}`;
    const partial = sessionStatus(s) === 'partial'
      ? ` · partial${s.completionPct !== undefined ? ` ${s.completionPct}%` : ''}`
      : '';
    const notes = s.notes ? ` · “${s.notes}”` : '';
    if (s.kind === 'lesmills') return `${when} · ${s.title} · ${formatDuration(s.elapsedSec)}${partial}${notes}`;
    if (s.kind === 'activity') return `${when} · ${s.title} · ${formatDuration(s.elapsedSec)}${s.variant ? ` · ${s.variant}` : ''}${notes}`;
    return `${when} · ${s.title} · ${s.mode} · ${s.actualSets ?? 0} sets · ${s.actualReps ?? 0} reps · ${s.variant ?? ''}${partial}${notes}`;
  }

  const heatDays = $derived.by(() => {
    const end = selectedDate > todayKey ? selectedDate : todayKey;
    return Array.from({ length: 42 }, (_, i) => shiftDateKey(end, i - 41));
  });

  const activeDef = $derived(DAILY_108.find((e) => e.id === active?.exerciseId) ?? null);
  /** Library entry -> staged def of the same name (guide rendering). */
  function stagedLibDef(entryName: string) {
    return DAILY_108.find((d) => d.stages?.length && d.name.toLowerCase() === entryName.trim().toLowerCase());
  }

  /** PDF-style calendar: week rows x Mon-Sun columns (filler week first). */
  const calendarRows = $derived.by(() => {
    const rows: { label: string; cells: (ScheduleDay | null)[] }[] = [];
    const filler = schedule.filter((d) => d.isFiller);
    rows.push({ label: 'Filler', cells: [null, null, null, null, ...filler] });
    for (let w = 1; w <= 9; w++) {
      const days = schedule.filter((d) => d.week === w);
      rows.push({ label: `Week ${w}`, cells: [...days, ...Array.from({ length: 7 - days.length }, () => null)] });
    }
    return rows;
  });

  /** Week row containing the selected day (defaults to today's week). */
  const currentWeekRow = $derived(
    calendarRows.find((r) => r.cells.some((c) => c?.date === selectedDate)) ??
      calendarRows.find((r) => r.cells.some((c) => c?.date === todayKey)) ??
      calendarRows[0]
  );

  const currentWeekIndex = $derived(calendarRows.indexOf(currentWeekRow));
  function shiftWeek(n: number) {
    const row = calendarRows[currentWeekIndex + n];
    const first = row?.cells.find((c) => c !== null);
    if (first) selectedDate = first.date;
  }

  const lmProgress = $derived.by(() => {
    const all = schedule.flatMap((d) => d.tracks);
    const done = new Set(
      sessions
        .filter((s) => s.kind === 'lesmills' && s.trackId && sessionStatus(s) === 'completed')
        .map((s) => s.trackId)
    );
    const partial = sessions.filter(
      (s) => s.kind === 'lesmills' && sessionStatus(s) === 'partial'
    ).length;
    return { done: all.filter((t) => done.has(t.id)).length, total: all.length, partial };
  });

</script>

<svelte:window onpointermove={wakeRail} onfocusin={wakeRail} />
{#snippet sideRail()}
  <nav class="side-rail {railIdle ? 'idle' : ''} {syncPill.kind === 'local-only' || syncPill.kind === 'failed' ? 'warn' : ''}" aria-label="Primary" onpointerenter={wakeRail}>
    <a class="side-item {routeView === 'today' && selectedDate !== todayKey ? 'on' : ''}" href="/" aria-label="Home"><span class="side-ic" aria-hidden="true"><HomeBold class="app-icon" width="20" height="20" aria-hidden="true" /></span><span class="side-tx">Home</span></a>
    <button class="side-item {routeView === 'today' && selectedDate === todayKey ? 'on' : ''}" onclick={() => { selectedDate = todayKey; goPath('/'); }} aria-label="Today, {formatDay(todayKey)}"><span class="side-ic" aria-hidden="true"><SunBold class="app-icon" width="20" height="20" aria-hidden="true" /></span><span class="side-tx">Today</span></button>
    <a class="side-item {routeView === 'week' ? 'on' : ''}" href="/week" aria-label="Week"><span class="side-ic" aria-hidden="true"><CalendarBold class="app-icon" width="20" height="20" aria-hidden="true" /></span><span class="side-tx">Week</span></a>
    <a class="side-item {routeView === 'month' ? 'on' : ''}" href="/month" aria-label="Month"><span class="side-ic" aria-hidden="true"><CalendarMinimalisticBold class="app-icon" width="20" height="20" aria-hidden="true" /></span><span class="side-tx">Month</span></a>
    <a class="side-item {routeView === 'settings' ? 'on' : ''}" href="/settings" aria-label="Settings"><span class="side-ic" aria-hidden="true"><SettingsBold class="app-icon" width="20" height="20" aria-hidden="true" /></span><span class="side-tx">Settings</span></a>
    <a class="side-item {routeView === 'configure' ? 'on' : ''}" href="/configure" aria-label="Menu"><span class="side-ic" aria-hidden="true"><HamburgerBold class="app-icon" width="20" height="20" aria-hidden="true" /></span><span class="side-tx">Menu</span></a>
    {#if profile}
      <a class="side-item nav-profile-item {routeView === 'settings' ? 'on' : ''}" href="/settings" aria-label="Profile — {profile.name} ({profile.email || 'local profile'})" title="{profile.name} · {profile.email || 'local profile'}"><span class="side-ic nav-avatar"><ProfileAvatar {profile} /></span><span class="side-tx">Profile</span></a>
    {/if}
    <span class="sync-pill kind-{syncPill.kind}" role="status"><span class="sync-dot" aria-hidden="true"></span>{syncPill.label}</span>
  </nav>
{/snippet}
{#if profile && !['session', 'stopconfirm', 'correct', 'configure'].includes(view)}
  {@render sideRail()}
{/if}
<div class="wrap {(view === 'session' || view === 'stopconfirm') && active?.kind === 'lesmills' ? 'wrap-immersive' : ''} view-{view}">

  {#if errorMsg}<div class="card err">{errorMsg}</div>{/if}
  {#if !loaded}<div class="card sub">{errorMsg ? `Couldn't load your data: ${errorMsg} — please reload the page.` : 'Loading…'}</div>{/if}
  {#if loaded && gateState !== 'app'}
    <div class="onboard-gate">
      {#if gateState === 'onboarding'}
        <div class="card sub" role="status">You're signed in. One-time setup — your profile syncs to your other devices automatically.</div>
        <Onboarding gate initialEmail={pendingEmail ?? undefined} initialName={remoteName} initialGender={remotePatch.gender ?? ''} initialAgeYears={remotePatch.ageYears} initialHeightCm={remotePatch.heightCm} userIdHint={onboardUserIdHint} onSave={onProfileSave} />
      {:else if gateState === 'link-waiting'}
        <div class="card onboard-card">
          <div class="eyebrow">Kata</div>
          <h1>Check your <em>email</em></h1>
          <div class="sub" role="status">We sent a sign-in link to {magicLinkSentEmail}. Open it on this device to finish signing in — your profile and tracking sync automatically.</div>
          <button class="btn btn-wide" style="margin-top:10px" onclick={() => magicLinkSentEmail && onNewEmail(magicLinkSentEmail)}>Resend link</button>
          <button class="btn btn-wide btn-ghost" style="margin-top:8px" onclick={() => (magicLinkSentEmail = null)}>Use a different email</button>
        </div>
      {:else if gateState === 'local-setup'}
        <div class="card sub" role="status">No email service is configured here, so setup stays on this device for now. Add your details to continue.</div>
        <Onboarding gate initialEmail={attemptedEmail ?? undefined} initialName={remoteName} initialGender={remotePatch.gender ?? ''} initialAgeYears={remotePatch.ageYears} initialHeightCm={remotePatch.heightCm} userIdHint={onboardUserIdHint} onSave={onProfileSave} />
      {:else}
        {#if magicLinkFailed}<div class="card" role="alert">Couldn't send the magic link — check your connection and try again.</div>{/if}
        <LoginGate {onNewEmail} />
      {/if}
    </div>
  {/if}

  {#if loaded && profile && showScan}
    <div class="onboard-gate">
      <MediaScan catalog={scanCatalog} linked={mediaLinks} onSave={onScanSave} onSkip={() => (showScan = false)} />
    </div>
  {/if}


  {#snippet stateLegend()}
    <div class="sub state-legend" aria-label="Day state legend">
      {#each DAY_STATE_LEGEND as item (item.state)}
        <span class="legend-item">
          <span class="legend-swatch {item.state === 'filler' ? 'is-filler' : item.state === 'today' ? 'is-today' : `state-${item.state}`}" aria-hidden="true"></span>
          <span aria-hidden="true">{item.glyph}</span> {item.label}
        </span>
      {/each}
    </div>
  {/snippet}

  {#if gateState === 'app'}
  {#if view === 'configure'}
    <div class="configure">
      <div class="section-head">
        <div class="eyebrow">Configure</div>
        <h1>Set things up</h1>
        <div class="sub">Arrow keys + Enter, or tap a tile.</div>
      </div>
      <div class="tv-grid" role="menu" aria-label="Configure menu" tabindex="-1" onkeydown={onTvKey}>
        {#each CONFIGURE_TILES as tile, i (tile.href)}
          <a
            class="tv-tile"
            href={tile.href}
            role="menuitem"
            tabindex={i === tvIndex ? 0 : -1}
            onfocus={() => (tvIndex = i)}
            onclick={() => (tvIndex = i)}
          >
            <span class="tv-tile-label">{tile.label}</span>
            <span class="tv-tile-hint">{tile.hint}</span>
            <span class="tv-tile-arrow" aria-hidden="true"><AltArrowRightBold class="app-icon" width="18" height="18" aria-hidden="true" /></span>
          </a>
        {/each}
      </div>
    </div>
  {:else if view === 'today'}
    <div class="today-grid">
{#snippet fitTestCard()}
    {#if loaded && fitDue.due}
      <PlanCard
        kind="test"
        title={fitCheckIns.length === 0 ? 'Baseline check-in' : 'This week’s check-in'}
        subtitle={`~15 minutes: scale, tape, timed tests. ${fitDue.streak > 0 ? `${fitDue.streak}-week streak — keep it alive.` : 'Progress beyond the scale number.'}`}
        artSrc={assetUrl('shao-cheer.webp')}
        mediaLabel="Fit Test"
        status="partial"
        groupLabel="Fit Test"
        progressPct={0}
        countLabel={fitDue.streak > 0 ? `${fitDue.streak}w streak` : undefined}
        ariaLabel="Weekly Fit Test due — open Fit Test"
        onOpen={() => goPath('/fit-test')}
      />
    {/if}
  {/snippet}
<DayDetail
      summary={selectedSummary}
      {exerciseMeta}
      fitDue={fitDueSelected}
      fitCard={fitTestCard}
      onExercise={(i) => exerciseFromDay(i, '/')}
      onTrack={(ts, action) => trackFromDay(ts, action, '/')}
    />
{#each customActives as prog (prog.id)}
    <div class="custom-today">
      <div class="section-head">
        <div class="eyebrow">Custom workout</div>
        <h1>{prog.name}</h1>
      </div>
      {#each prog.customWorkout!.exercises as ex (ex.exerciseId + ':' + (ex.variant ?? ''))}
        {const total = $derived(plannedTotal(ex))}
        {const done = $derived(totals.perExercise[ex.exerciseId] ?? 0)}
        <div class="suggestion-card">
          <div class="suggestion-main">
            <h3>{builderNameFor(ex)}</h3>
            {#if ex.interval}
              <p>Intervals {ex.interval.workSec}s work · {ex.interval.restSec}s rest · {ex.interval.rounds} rounds — done ×{intervalDoneCount(ex)} today</p>
            {:else}
              <p>{expandSets(ex).join(' · ')}{ex.weight ? ` · ${ex.weight}` : ''} — {Math.min(done, total)}/{total} reps today</p>
            {/if}
          </div>
          {#if ex.interval}
            <button class="btn2" onclick={() => timerFromCustom(ex)}>Timer</button>
          {:else}
            <button class="btn2" onclick={() => customFromToday(ex)}>{done >= total ? 'Again' : 'Start'}</button>
          {/if}
        </div>
      {/each}
    </div>
{/each}
{#each ytIncluded as prog (prog.id)}
    <div class="custom-today">
      <div class="suggestion-card">
        <div class="suggestion-main">
          <span class="tag">YouTube program</span>
          <h3>{prog.name}</h3>
          <p>{linkedYoutubeFile(prog) ? `Linked video: ${linkedYoutubeFile(prog)!.fileName}` : `Plays on YouTube · typical session ~${youtubeMinutesFor(prog)} min`}</p>
        </div>
        <button class="btn2" onclick={() => startYoutube(prog)}>{linkedYoutubeFile(prog) ? 'Play' : 'Start on YouTube'}</button>
      </div>
    </div>
{/each}
{#if directionPrompt}
    <div class="suggestion-card direction-prompt">
      <div class="suggestion-main">
        <span class="tag">Weekly check-in</span>
        <h3>How did that week feel?</h3>
        <p>Continue at this level, step up, or step back — your suggestions adjust right away.</p>
      </div>
      <div class="suggestion-actions">
        <button class="btn2" onclick={() => setDirection('hold')}>Continue</button>
        <button class="btn2" onclick={() => setDirection('up')}>Step up</button>
        <button class="btn2" onclick={() => setDirection('down')}>Step back</button>
      </div>
    </div>
{/if}
{#if suggestions.length}
    <div class="suggestions">
      <div class="section-head">
        <div class="eyebrow">Suggested for you</div>
        <h1>{#if hasBaseline}Your starter <em>plan</em>{:else if plan.entries.length === 0}No plan <em>yet</em>{:else}Complete your <em>setup</em>{/if}</h1>
        <div class="sub">{#if hasBaseline}Built from your baseline ({effectiveCapability}) — add what fits; programs above your level aren't suggested.{:else if mediaLinks.length}Your folder matched {mediaLinks.length} video{mediaLinks.length === 1 ? '' : 's'} to the catalog — add the programs you want; nothing is planned until you do.{:else}Nothing is planned until you add a program. Your baseline fit test calibrates the stretch suggestion.{/if}</div>
      </div>
      {#each suggestions as s (s.program.id)}
        <div class="suggestion-card">
          <div class="suggestion-main">
            <span class="tag">{s.tag}</span>
            <h3>{s.program.name}</h3>
            <p>{s.rationale}</p>
          </div>
          <div class="suggestion-actions">
            {#if youtubeUrlFor(s.program)}
              <button class="btn2" onclick={() => startYoutube(s.program)}>{linkedYoutubeFile(s.program) ? 'Play' : 'Start on YouTube'}</button>
            {/if}
            <button class="btn2" onclick={() => addSuggestion(s.program)}>Add to plan</button>
          </div>
        </div>
      {/each}
    </div>
{/if}
    </div>
  {/if}


  {#if view === 'week'}
    <div class="section-head">
      <div class="eyebrow">{plan.name} · foundation + block</div>
      <h1>This <em>week</em></h1>
      <div class="sub">Mon–Sun at a glance — tap a day for its combined checklist.</div>
    </div>
    <div class="week-grid" role="list" aria-label="Week days">
      {#each weekSummaries as ds, i (ds.date)}
        {const st = $derived(dayState(ds))}
        <button
          class="week-day {st.className} {ds.date === selectedDate ? 'selected' : ''}"
          onclick={() => openPlanDay(ds.date)}
          aria-pressed={ds.date === selectedDate}
          aria-label="{formatDay(ds.date)}{ds.isToday ? ', today' : ''}, {st.label}: {ds.block.label ?? 'no block workout'}, foundation {ds.foundation.totalReps} of {ds.foundation.target}, {Math.round(ds.overallPercent)} percent"
        >
          <span class="week-day-head"><b>{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][i]}</b><span>{Number(ds.date.slice(8))}{ds.isToday ? ' · today' : ''}</span></span>
          <span class="week-day-block">
            {#if ds.block.tracks.length > 0}
              <span class="week-glyph" aria-hidden="true">{st.glyph}</span> {ds.block.tracks.map((t) => t.track.title).join(' + ')}
              <span class="sub">{ds.block.doneCount}/{ds.block.tracks.length} done{ds.block.isFiller ? ' · filler' : ''}</span>
            {:else if ds.block.isRest}
              <span class="week-glyph" aria-hidden="true"><MoonBold class="app-icon" width="16" height="16" aria-hidden="true" /></span> Rest{ds.block.isFiller ? ' · filler' : ''}
            {:else}
              No block workout
            {/if}
          </span>
          {#if ds.foundationIncluded}
            <span class="week-day-foundation">
              <span class="ring ring-sm" role="img" aria-label="Foundation {Math.round(ds.foundation.percent)} percent">
                <svg width="44" height="44" viewBox="0 0 44 44"><circle class="ring-track" cx="22" cy="22" r="18" fill="none" stroke-width="5"/><circle class="ring-value" cx="22" cy="22" r="18" fill="none" stroke-width="5" stroke-dasharray="113" stroke-dashoffset={113 - 113 * Math.min(1, ds.foundation.percent / 100)} /></svg>
                <span class="ring-center"><span class="ring-num ring-num-sm">{Math.round(ds.foundation.percent)}%</span></span>
              </span>
              <span class="sub">{ds.foundation.totalReps}/{ds.foundation.target} reps</span>
            </span>
            <span class="bar" aria-hidden="true"><span class="fill calm" style="width:{Math.min(100, ds.foundation.percent)}%"></span></span>
          {/if}
        </button>
      {/each}
    </div>
    {@render stateLegend()}
    <DayDetail
      summary={selectedSummary}
      {exerciseMeta}
      fitDue={fitDueSelected}
      onExercise={(i) => exerciseFromDay(i, '/week')}
      onTrack={(ts, action) => trackFromDay(ts, action, '/week')}
    />
  {/if}

  {#if view === 'month'}
    <div class="section-head">
      <div class="eyebrow">{plan.name} · foundation + block</div>
      <h1>This <em>month</em></h1>
      <div class="sub">
        {monthLabel(monthAnchor)} · {Math.round(monthSummaryData.adherencePercent)}% adherence
        ({monthSummaryData.elapsedDays} day{monthSummaryData.elapsedDays === 1 ? '' : 's'} so far) ·
        foundation {Math.round(monthSummaryData.foundationPercent)}% avg · {monthSummaryData.foundationReps} reps ·
        block {monthSummaryData.blockDaysDone}/{monthSummaryData.blockDaysScheduled} days done
        ({monthSummaryData.blockTracksDone}/{monthSummaryData.blockTracksTotal} tracks)
      </div>
    </div>
    <div class="month-grid month-head" aria-hidden="true">
      <span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span><span>Sun</span>
    </div>
    {#each monthCells as row, ri (ri)}
      <div class="month-grid">
        {#each row as cell (cell.date)}
          {const ds = $derived(cell.summary)}
          {const st = $derived(dayState(ds))}
          <button
            class="month-cell {!cell.inMonth ? 'outside' : ''} {st.className} {ds.date === selectedDate ? 'selected' : ''}"
            onclick={() => openPlanDay(ds.date)}
            aria-pressed={ds.date === selectedDate}
            aria-label="{formatDay(ds.date)}{ds.isToday ? ', today' : ''}, {st.label}: {ds.block.label ?? 'no block workout'}, foundation {ds.foundation.totalReps} of {ds.foundation.target} reps, {Math.round(ds.overallPercent)} percent"
            title="{formatDay(ds.date)} · {st.glyph} {st.label} · {ds.block.label ?? 'No block workout'} · {ds.foundation.totalReps}/{ds.foundation.target} reps"
          >
            <span class="month-cell-top">
              <span class="month-date">{Number(ds.date.slice(8))}</span>
              <span class="month-glyph" aria-hidden="true">{st.glyph}</span>
            </span>
            {#if ds.foundationIncluded}
              <span class="month-ring" aria-hidden="true">
                <svg width="30" height="30" viewBox="0 0 30 30"><circle class="ring-track" cx="15" cy="15" r="12" fill="none" stroke-width="4"/><circle class="ring-value" cx="15" cy="15" r="12" fill="none" stroke-width="4" stroke-dasharray="75" stroke-dashoffset={75 - 75 * Math.min(1, ds.foundation.percent / 100)} /></svg>
              </span>
              <span class="month-detail">
                <span class="month-block-label">{ds.block.tracks.length > 0 ? ds.block.tracks.map((t) => t.track.title).join(' + ') : ds.block.isRest ? 'Rest' : '—'}{ds.block.isFiller ? ' · filler' : ''}</span>
                <span class="bar" aria-hidden="true"><span class="fill calm" style="width:{Math.min(100, ds.foundation.percent)}%"></span></span>
                <span class="sub">{ds.foundation.totalReps}/{ds.foundation.target} · {Math.round(ds.foundation.percent)}%</span>
              </span>
            {/if}
          </button>
        {/each}
      </div>
    {/each}
    <div class="sub">Ring = foundation % of {DAILY_TARGET_TOTAL} · tap a day for its checklist</div>
    {@render stateLegend()}
    <DayDetail
      summary={selectedSummary}
      {exerciseMeta}
      fitDue={fitDueSelected}
      onExercise={(i) => exerciseFromDay(i, '/month')}
      onTrack={(ts, action) => trackFromDay(ts, action, '/month')}
    />
  {/if}

  {#if view === 'activeProgram' && routeProgram && routeProgram.slug === 'les-mills-combat-hybrid' && routeIsCurrent}
    <button class="back" onclick={() => go('active')}><AltArrowLeftBold class="app-icon" width="1em" height="1em" aria-hidden="true" /> {plan.name}</button>
    <div class="card">
      {#if coverUrl}
        <img class="cover-banner" src={coverUrl} alt="Les Mills Combat cover" />
      {:else}
        <div class="cover-fallback cover-banner" aria-hidden="true">Les Mills Combat</div>
      {/if}
      <div class="mascot-header">
        <div>
          <div class="tag">Les Mills Combat · Ultimate Warrior Hybrid</div>
          <h3>{formatDay(selectedDate)}</h3>
        </div>
        <img class="mascot mascot-header-img" src={dayEntry && dayEntry.tracks.length > 0 && lesMillsComplete ? assetUrl('lin-thumbsup.webp') : dayEntry?.tracks.some((t) => t.title.includes('Inner Warrior')) ? assetUrl('lin-stretch.webp') : assetUrl('lin-kick.webp')} width="480" height="480" loading="lazy" decoding="async" alt="" aria-hidden="true" />
      </div>
      {#if folderState === 'none'}
        <div class="sub" style="margin:8px 0">Grant the program folder once to play videos inside kata and load the cover. Files stay on this Mac — nothing is uploaded or copied.</div>
        <button class="btn2" onclick={grantFolder}>Grant ~/Fitness/Les Mills Combat folder</button>
      {:else if folderState === 'needs-permission'}
        <div class="sub" style="margin:8px 0">Video folder remembered — reconnect to play video and load the cover.</div>
        <button class="btn2" onclick={reconnectFolder}>Reconnect video folder</button>
      {:else if folderState === 'unsupported'}
        <div class="sub" style="margin:8px 0">This browser can't grant folders (Safari/iPhone): pick the video file in the session, or track with the timer only.</div>
      {:else}
        <div class="sub" style="margin:8px 0">Video folder connected{dirHandle ? `: ${dirHandle.name}` : ''} · <button class="linklike" onclick={grantFolder}>change</button></div>
      {/if}
      {#if !dayEntry}
        <div class="sub">Outside the program calendar (filler Jan 1–3, Week 1 starts Mon Jan 4, 2027).</div>
      {:else if dayEntry.isRest}
        <div class="mascot-note mascot-note-large">
          <img class="mascot mascot-note-img" src={assetUrl('lin-meditate.webp')} width="480" height="480" loading="lazy" decoding="async" alt="Lin, the calm indigo chibi mascot, meditating" />
          <div>
            <div class="mascot-note-line">Rest is training too.</div>
            <div class="sub">Rest day{dayEntry.isFiller ? ' (filler)' : ` · Week ${dayEntry.week}`}. Daily 108 still counts if you want it.</div>
          </div>
        </div>
      {:else}
        <div class="sub">
          {dayEntry.isFiller ? 'Filler day' : `Week ${dayEntry.week} · Day ${dayEntry.dayInWeek}`}
          · {dayEntry.tracks.filter((t) => doneTracks.has(t.id)).length} of {dayEntry.tracks.length} done
          {#if partialTracks.size > 0}· {partialTracks.size} partial{/if}
        </div>
        <div class="bar"><div class="fill" style="width:{(dayEntry.tracks.filter((t) => doneTracks.has(t.id)).length / dayEntry.tracks.length) * 100}%"></div></div>
        {#each dayEntry.tracks as track, ti (track.id)}
          {const locked = $derived(dayEntry.tracks.slice(0, ti).some((t) => !doneTracks.has(t.id)))}
          {const partial = $derived(partialTracks.get(track.id))}
          <div class="track">
            <div>
              <b>{ti + 1}. {trackDisplayTitle(track)}</b>
              {#if partial && !doneTracks.has(track.id)}
                <span class="badge-partial">Partial{partial.completionPct !== undefined ? ` · ${partial.completionPct}%` : ''}{partial.videoPositionSec !== undefined ? ` · at ${formatDuration(partial.videoPositionSec)}` : ''}</span>
                <div class="mascot-note mascot-note-partial">
                  <img class="mascot mascot-note-img" src={assetUrl('shao-tired.webp')} width="480" height="480" loading="lazy" decoding="async" alt="" aria-hidden="true" />
                  <span>Pick it back up — you’ve got this.</span>
                </div>
              {/if}
            </div>
            {#if doneTracks.has(track.id)}
              <span class="done-with-mascot">
                <img class="mascot mascot-done-img" src={assetUrl('lin-thumbsup.webp')} width="480" height="480" loading="lazy" decoding="async" alt="" aria-hidden="true" />
                <span class="ok">Done <CheckBold class="app-icon" width="1em" height="1em" aria-hidden="true" /></span>
              </span>
            {:else if partial}
              <span class="track-actions">
                <button class="btn" onclick={() => startLesMills(track, partial)}>Resume</button>
                <button class="btn2" onclick={() => startLesMills(track, partial, true)}>Restart</button>
                <button class="btn2" onclick={() => markTrackComplete(partial, track)}>Mark complete</button>
              </span>
            {:else if locked}
              <span class="sub">Up next after track {ti}</span>
            {:else}
              <button class="btn" onclick={() => startLesMills(track)}>Start</button>
            {/if}
          </div>
        {/each}
        <div class="sub">Start opens the session with video playing. Done = reached the workout's end (learned content end, or 95% — credits/trainer tail is skippable); stopping early saves a partial you can resume.</div>
      {/if}
    </div>

    <div class="card">
      <div class="tag">Ultimate Warrior Hybrid · 60-day calendar</div>
      <div class="seg">
        <button class={lmCalMode === 'week' ? 'on' : ''} onclick={() => (lmCalMode = 'week')}>This Week</button>
        <button class={lmCalMode === 'full' ? 'on' : ''} onclick={() => (lmCalMode = 'full')}>Full Calendar</button>
      </div>
      {#if lmCalMode === 'week'}
        <div class="daynav">
          <button class="btn2" disabled={currentWeekIndex <= 0} onclick={() => shiftWeek(-1)} aria-label="Previous week"><AltArrowLeftBold class="app-icon" width="1em" height="1em" aria-hidden="true" /> Prev</button>
          <span class="cnt">{currentWeekRow.label}</span>
          <button class="btn2" disabled={currentWeekIndex >= calendarRows.length - 1} onclick={() => shiftWeek(1)} aria-label="Next week">Next <AltArrowRightBold class="app-icon" width="18" height="18" aria-hidden="true" /></button>
        </div>
        <div class="sub" style="margin-bottom:10px">Tap a day for its tracks</div>
        {#each currentWeekRow.cells as cell, ci (ci)}
          {#if cell}
            {const doneCount = $derived(cell.tracks.filter((t) => completedTrackIds(sessions, cell.date).has(t.id)).length)}
            {const st = $derived(dayState(summaryFor(cell.date)))}
            <button
              class="weekcard {st.className} {cell.date === selectedDate ? 'selected' : ''}"
              onclick={() => (selectedDate = cell.date)}
              aria-label="{formatDay(cell.date)}, {st.label}: {cell.label}"
            >
              <span class="row">
                <b>{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][ci]} {Number(cell.date.slice(8))}{cell.date === todayKey ? ' · today' : ''}{cell.isFiller ? ' · filler' : ''}</b>
                <span class="cnt"><span class="week-glyph" aria-hidden="true">{st.glyph}</span>{#if cell.tracks.length > 0} {doneCount}/{cell.tracks.length}{/if}</span>
              </span>
              <span class="weeklabel">{cell.label}</span>
              {#if cell.tracks.length > 1}<span class="sub">{cell.tracks.map((t) => t.title).join(' + ')}</span>{/if}
            </button>
          {/if}
        {/each}
      {:else}
      <div class="calgrid calhead">
        <span></span><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span><span>Sun</span>
      </div>
      {#each calendarRows as row (row.label)}
        <div class="calgrid">
          <span class="calweek">{row.label}</span>
          {#each row.cells as cell, ci (ci)}
            {#if cell}
              {const doneCount = $derived(cell.tracks.filter((t) => completedTrackIds(sessions, cell.date).has(t.id)).length)}
              {const st = $derived(dayState(summaryFor(cell.date)))}
              <button
                class="calcell {st.className} {cell.date === selectedDate ? 'selected' : ''}"
                onclick={() => (selectedDate = cell.date)}
                title="{formatDay(cell.date)} · {st.glyph} {st.label} · {cell.label}"
                aria-label="{formatDay(cell.date)}, {st.label}: {cell.label}"
              >
                <span class="caldate">{Number(cell.date.slice(8))} <span class="week-glyph" aria-hidden="true">{st.glyph}</span></span>
                <span class="callabel">{cell.label}</span>
              </button>
            {:else}
              <span class="calcell empty"></span>
            {/if}
          {/each}
        </div>
      {/each}
      <div class="sub" style="margin-top:8px">Tap a day to see its tracks above. Rest every Sunday.</div>
      {@render stateLegend()}
      {/if}
    </div>
  {/if}

  {#if view === 'activeProgram' && routeProgram && routeProgram.slug === 'daily-108' && routeIsCurrent}
    <button class="back" onclick={() => go('active')}><AltArrowLeftBold class="app-icon" width="1em" height="1em" aria-hidden="true" /> {plan.name}</button>
    <div class="row" style="margin-bottom:10px">
      <div><div class="eyebrow">Six exercises · 108 each</div><h3 style="margin:0">Daily <em>108</em></h3></div>
      <span class="daily-head-side">
        {#if dailyComplete}
          <span class="mascot-pair celebrate" aria-hidden="true">
            <img class="mascot mascot-header-img" src={assetUrl('lin-thumbsup.webp')} width="480" height="480" loading="lazy" decoding="async" alt="" />
            <img class="mascot mascot-header-img mascot-overlap" src={assetUrl('shao-cheer.webp')} width="480" height="480" loading="lazy" decoding="async" alt="" />
          </span>
        {:else}
          <img class="mascot mascot-header-img" src={assetUrl('shao.webp')} width="480" height="480" loading="lazy" decoding="async" alt="" aria-hidden="true" />
        {/if}
        <span class="cnt">{totals.total} / {DAILY_TARGET_TOTAL}{#if totals.total > 0} <FireBold class="app-icon" width="1em" height="1em" aria-hidden="true" />{/if}</span>
      </span>
    </div>
    <div class="grid">
      {#each DAILY_108 as def, i (def.id)}
        {const st = $derived(stateById.get(def.id))}
        {const count = $derived(totals.perExercise[def.id] ?? 0)}
        <button
          class="excard"
          style="--hue:var(--c-{['calm','warm','gold-2','mist-hue','warm-2','sky-hue'][i]})"
          onclick={() => pickExercise(i)}
          onmouseenter={() => motionAllowed && (animCardId = def.id)}
          onmouseleave={() => animCardId === def.id && (animCardId = null)}
          onfocus={() => motionAllowed && (animCardId = def.id)}
          onblur={() => animCardId === def.id && (animCardId = null)}
        >
          <div class="row">
            <span class="ex-tile" aria-hidden="true">
              {#if motionAllowed && animCardId === def.id && animFor(def.id, st?.variant ?? def.defaultVariant) && !failedAnims.includes(animFor(def.id, st?.variant ?? def.defaultVariant) ?? '')}
                <img class="mascot ex-mascot" src={animFor(def.id, st?.variant ?? def.defaultVariant)} width="256" height="256" loading="lazy" decoding="async" alt="" onerror={() => markAnimFailed(animFor(def.id, st?.variant ?? def.defaultVariant))} />
              {:else}
                <img class="mascot ex-mascot" src={exerciseTile(def.id, st?.variant ?? def.defaultVariant).staticSrc} width="480" height="480" loading="lazy" decoding="async" alt="" />
              {/if}
            </span>
            <div class="ring" role="img" aria-label="{def.name} {count} of {def.target}">
              <svg width="54" height="54" viewBox="0 0 54 54"><circle class="ring-track" cx="27" cy="27" r="22" fill="none" stroke-width="6"/><circle class="ring-value" cx="27" cy="27" r="22" fill="none" stroke-width="6" stroke-dasharray="138" stroke-dashoffset={138 - 138 * Math.min(1, count / def.target)} /></svg>
              <div class="ring-center"><span class="ring-num" style="font-size:15px">{#if count >= def.target}<CheckBold class="app-icon" width="16" height="16" aria-hidden="true" />{:else}{count}{/if}</span></div>
            </div>
          </div>
          <b>{def.name}</b>
          <div class="sub">{def.id === 'surya-namaskar' ? '' : `${st?.variant ?? def.defaultVariant} · `}Target {def.target}</div>
          <div class="bar"><div class="fill" style="width:{Math.min(100, (count / def.target) * 100)}%"></div></div>
          <div class="row"><span class="cnt">{count} / {def.target}</span><span class="ex-start">{#if count >= def.target}Done{:else}Start <AltArrowRightBold class="app-icon" width="1em" height="1em" aria-hidden="true" />{/if}</span></div>
        </button>
      {/each}
    </div>
    <div class="note">Partial day? It closes at the % you reached — no debt carried to tomorrow.</div>
  {/if}

  {#if view === 'redirect'}
    <div class="card sub">Taking you to your active plan…</div>
  {/if}

  {#if view === 'notfound' || ((view === 'activeProgram' || view === 'program') && loaded && !routeProgram)}
    <div class="card" style="text-align:center">
      <img class="mascot mascot-note-img" src={assetUrl('lin-meditate.webp')} width="480" height="480" loading="lazy" decoding="async" alt="" aria-hidden="true" />
      <h3>That path isn't on the calendar</h3>
      <div class="sub">No program matches “{programParam ?? ''}”. It may have been renamed — pick from your plan or the catalog.</div>
      <div class="plan-actions" style="justify-content:center">
        <button class="btn" onclick={() => go('active')}>Open {plan.name}</button>
        <button class="btn2" onclick={() => go('programs')}>Browse programs</button>
      </div>
    </div>
  {/if}

  {#if view === 'activeProgram' && routeProgram && loaded && !routeIsCurrent}
    <button class="back" onclick={() => go('active')}><AltArrowLeftBold class="app-icon" width="1em" height="1em" aria-hidden="true" /> {plan.name}</button>
    <div class="card" style="text-align:center">
      <div class="program-cover" style="background:{routeProgram.gradient}" aria-hidden="true"><img class="mascot" src={programTile(routeProgram.slug).staticSrc} width="480" height="480" loading="lazy" decoding="async" alt="" /></div>
      <h3>{routeProgram.name}</h3>
      <div class="sub">
        {#if routeEntry?.status === 'queued'}
          Queued as a {routeEntry.durationDays}-day block{entryDates(routeEntry) ? ` · ${entryDates(routeEntry)}` : ''}.{routeProgram.status === 'coming-soon' ? ' Needs import before it can be tracked.' : ' It becomes current when the block ahead completes.'}
        {:else if routeEntry?.status === 'completed'}
          Block completed Its logged data is kept in History.
        {:else if routeProgram.status === 'coming-soon'}
          Coming soon — queue it as a future block; it needs import before tracking.
        {:else}
          Not in {plan.name} right now. Its logged data is kept; add it back to train it here.
        {/if}
      </div>
      <div class="plan-actions" style="justify-content:center">
        {#if routeEntry?.status === 'completed' || routeEntry?.status === 'queued'}
          <button class="btn" onclick={() => reactivate(routeProgram)}>Make current block</button>
        {:else if !routeEntry}
          <button class="btn" onclick={() => togglePlanProgram(routeProgram)}>{routeProgram.status === 'coming-soon' ? 'Queue as block' : `Add to ${plan.name}`}</button>
        {/if}
        <button class="btn2" onclick={() => goPath(programPath(routeProgram.slug))}>Program details</button>
      </div>
    </div>
  {/if}

  {#if view === 'active'}
    <div class="section-head">
      <div class="eyebrow">One active plan</div>
      <h1>{plan.name}</h1>
      <div class="sub">{formatDay(selectedDate)} · {combinedSummary}</div>
    </div>
    <div class="today-grid">
      {#each current as prog (prog.id)}
        <div class="card tap" role="button" tabindex="0" onclick={() => goPath(activeProgramPath(prog.slug))} onkeydown={(e) => e.key === 'Enter' && goPath(activeProgramPath(prog.slug))}>
          <div class="row">
            {#if prog.slug === 'les-mills-combat-hybrid' && coverUrl}
              <img class="cover-thumb" src={coverUrl} alt="" aria-hidden="true" />
            {:else}
              <div class="program-cover program-cover-sm" style="background:{prog.gradient}" aria-hidden="true"><img class="mascot" src={programTile(prog.slug).staticSrc} width="480" height="480" loading="lazy" decoding="async" alt="" /></div>
            {/if}
            <div style="flex:1">
              <div class="tag">{planEntry(plan, prog.id)?.role === 'foundation' ? 'Foundation · always on' : `Current block${activeBlock?.durationDays ? ` · ${activeBlock.durationDays} days` : ''}`}</div>
              <h3>{prog.name}</h3>
              <div class="sub">
                {#if prog.slug === 'les-mills-combat-hybrid'}
                  {#if dayEntry}{dayEntry.isFiller ? 'Filler day' : dayEntry.isRest ? 'Rest day' : `Week ${dayEntry.week} · Day ${dayEntry.dayInWeek}`} — {dayEntry.label}{#if dayEntry.tracks.length > 0} · {dayEntry.tracks.filter((t) => doneTracks.has(t.id)).length}/{dayEntry.tracks.length} done{/if}{#if partialTracks.size > 0} · partial{/if}{:else}No workout scheduled this day{/if}
                {:else if prog.slug === 'daily-108'}
                  {totals.total} / {DAILY_TARGET_TOTAL} reps · {Math.round(totals.percent)}% today
                {:else}
                  {prog.description}
                {/if}
              </div>
            </div>
            <div class="chev" aria-hidden="true"><AltArrowRightBold class="app-icon" width="18" height="18" aria-hidden="true" /></div>
          </div>
          {#if prog.slug === 'daily-108'}
            <div class="bar"><div class="fill" style="width:{Math.min(100, totals.percent)}%"></div></div>
          {/if}
        </div>
      {/each}
      {#if upNext}
        <div class="card tap" role="button" tabindex="0" onclick={() => goPath(programPath(upNext.prog.slug))} onkeydown={(e) => e.key === 'Enter' && goPath(programPath(upNext.prog.slug))}>
          <div class="row">
            <div class="program-cover program-cover-sm" style="background:{upNext.prog.gradient}" aria-hidden="true"><img class="mascot" src={programTile(upNext.prog.slug).staticSrc} width="480" height="480" loading="lazy" decoding="async" alt="" /></div>
            <div style="flex:1">
              <div class="tag">Up next · queued block</div>
              <h3>{upNext.prog.name}</h3>
              <div class="sub">{upNext.entry.durationDays} days{upNext.proj?.startDate ? ` · projected ${formatDay(upNext.proj.startDate)} – ${formatDay(upNext.proj.endDate ?? upNext.proj.startDate)}` : ''}{upNext.prog.status === 'coming-soon' ? ' · needs import' : ''}</div>
            </div>
            <div class="chev" aria-hidden="true"><AltArrowRightBold class="app-icon" width="18" height="18" aria-hidden="true" /></div>
          </div>
        </div>
      {/if}
      <div class="card">
        <div class="tag">Foundation + rotating blocks</div>
        <div class="sub">Foundation stays always-on; blocks rotate on top. Complete the current block to advance the queue — history is kept.</div>
        <div class="plan-actions">
          {#if activeBlock}<button class="btn2" onclick={completeBlockAndAdvance}>Complete block &amp; advance</button>{/if}
          <button class="btn2" onclick={() => go('programs')}>Edit plan in Programs</button>
        </div>
      </div>
    </div>
  {/if}

  {#if view === 'programs'}
    <div class="section-head">
      <div class="eyebrow">Catalog · plan builder</div>
      <h1>Programs</h1>
      <div class="sub">Mix and match calendars and daily routines into your one active plan.</div>
    </div>
    <div class="card yt-add-card">
      <div class="row" style="justify-content:space-between;align-items:center;margin:0">
        <div><div class="tag">Your playlists</div><h3 style="margin:4px 0">Add a YouTube playlist</h3></div>
        <button class="btn2" onclick={() => (showAddYt = !showAddYt)}>{showAddYt ? 'Close' : 'Add a YouTube playlist'}</button>
      </div>
      {#if showAddYt}
        <p class="sub">Paste a playlist link. We can't pull its title, creator or length automatically — fill the gaps below and we'll suggest level and session length from the title. Playlists stay private on this device unless you choose to share a public one to the catalog.</p>
        <label class="field"><span>Playlist link</span><input type="url" placeholder="Paste a YouTube playlist link" bind:value={ytLink} oninput={() => { ytFetchedFor = ''; ytFetchedItems = []; }} /></label>
        <div class="row" style="margin:0 0 8px"><button class="btn2" onclick={fetchYtInfo}>Fetch playlist info</button></div>
        {#if ytInfoMsg}<div class="sub" role="status">{ytInfoMsg}</div>{/if}
        <label class="field"><span>Title</span><input type="text" placeholder="Playlist title" bind:value={ytTitle} oninput={ytTitleChanged} /></label>
        <label class="field"><span>Creator / channel (optional)</span><input type="text" placeholder="Who made this playlist?" bind:value={ytCreator} /></label>
        <div class="field"><span>Level</span>
          <div class="seg" role="group" aria-label="Playlist level">
            {#each [['beginner', 'Beginner'], ['intermediate', 'Intermediate'], ['advanced', 'Advanced'], ['expert', 'Expert']] as [v, t] (v)}
              <button class={ytDifficulty === v ? 'on' : ''} aria-pressed={ytDifficulty === v} onclick={() => (ytDifficulty = v as Difficulty)}>{t}</button>
            {/each}
          </div>
        </div>
        <label class="field"><span>Typical session (minutes)</span><input type="number" min="5" max="120" aria-label="Typical session minutes" bind:value={ytMinutes} /></label>
        <div class="field"><span>This playlist is</span>
          <div class="seg" role="group" aria-label="Playlist owner">
            <button class={ytOwnership === 'mine' ? 'on' : ''} aria-pressed={ytOwnership === 'mine'} onclick={() => (ytOwnership = 'mine')}>My playlist</button>
            <button class={ytOwnership === 'theirs' ? 'on' : ''} aria-pressed={ytOwnership === 'theirs'} onclick={() => (ytOwnership = 'theirs')}>Someone else’s playlist</button>
          </div>
        </div>
        <div class="field"><span>Sharing</span>
          <div class="seg" role="group" aria-label="Playlist sharing">
            <button class={ytVisibility === 'private' ? 'on' : ''} aria-pressed={ytVisibility === 'private'} onclick={() => (ytVisibility = 'private')}>Keep private</button>
            <button class={ytVisibility === 'public-catalog' ? 'on' : ''} aria-pressed={ytVisibility === 'public-catalog'} onclick={() => (ytVisibility = 'public-catalog')}>Share to catalog</button>
          </div>
        </div>
        {#if ytVisibility === 'public-catalog'}
          <label class="row"><input type="checkbox" bind:checked={ytConfirmPublic} /> <span>This is a public playlist — add it to the shared catalog (reviewed on catalog update). Private/personal playlists should stay private.</span></label>
        {/if}
        <label class="row"><input type="checkbox" bind:checked={ytAddToPlan} /> <span>Add to my plan</span></label>
        {#each ytErrors as e (e)}<div class="onboard-err">{e}</div>{/each}
        <button class="btn btn-wide" style="margin-top:10px" onclick={saveYoutubePlaylist}>Save playlist</button>
      {/if}
    </div>

    <div class="card">
      <div class="tag">Your active plan</div>
      <div class="plan-rename">
        <input aria-label="Plan name" bind:value={planNameInput} maxlength="60" />
        <button class="btn2" onclick={savePlanName}>Rename</button>
      </div>
      <div class="sub" style="margin-top:8px">Combined daily load: <b>{combinedSummary}</b></div>
      {#if planMsg}<div class="sub plan-msg" role="status">{planMsg}</div>{/if}
      <div class="timeline" aria-label="Plan timeline">
        <div class="timeline-row">
          <span class="timeline-label">Foundation</span>
          <div class="timeline-track"><div class="timeline-foundation">{included.filter((x) => planEntry(plan, x.id)?.role === 'foundation').map((x) => x.name).join(' + ') || '—'} · always on</div></div>
        </div>
        <div class="timeline-row">
          <span class="timeline-label">Blocks</span>
          <div class="timeline-track timeline-blocks">
            {#each projected as b (b.entry.programId)}
              {const prog = $derived(catalog.find((x) => x.id === b.entry.programId))}
              {#if prog}
                <div class="timeline-seg {b.entry.status === 'active' ? 'seg-active' : 'seg-queued'}" style="flex-grow:{b.entry.durationDays ?? 30}" title="{prog.name} · {b.entry.durationDays} days · {b.startDate ? formatDay(b.startDate) : ''} – {b.endDate ? formatDay(b.endDate) : ''}">
                  <b>{prog.name}</b>
                  <span>{b.entry.durationDays}d · {b.startDate ? formatDay(b.startDate) : ''} – {b.endDate ? formatDay(b.endDate) : ''}{b.projected ? ' (projected)' : ''}</span>
                </div>
              {/if}
            {/each}
            {#if projected.length === 0}<div class="timeline-seg seg-queued">No block queued — foundation only</div>{/if}
          </div>
        </div>
      </div>

      {#each included as prog, i (prog.id)}
        {const entry = $derived(planEntry(plan, prog.id))}
        <div class="plan-row plan-entry">
          <span class="program-cover program-cover-xs" style="background:{prog.gradient}" aria-hidden="true"><img class="mascot" src={programTile(prog.slug).staticSrc} width="480" height="480" loading="lazy" decoding="async" alt="" /></span>
          <span class="plan-row-main">
            <b>{prog.name}</b>
            <span class="sub">
              {#if entry?.role === 'foundation'}Foundation · always on, no end date
              {:else if entry?.status === 'active'}Current block · {entry.durationDays} days · {entryDates(entry)}
              {:else if entry?.status === 'queued'}Queued block · {entry.durationDays} days · {entryDates(entry)}{prog.status === 'coming-soon' ? ' · needs import' : ''}
              {:else if entry?.status === 'completed'}Completed block · {entry.durationDays} days · {entryDates(entry)}
              {/if}
            </span>
            <span class="plan-entry-controls">
              <label class="sub">Role
                <select aria-label="Role for {prog.name}" value={entry?.role} onchange={(e) => changeEntryRole(prog, (e.target as HTMLSelectElement).value as 'foundation' | 'block')}>
                  <option value="foundation">Foundation</option>
                  <option value="block">Block</option>
                </select>
              </label>
              {#if entry?.role === 'block'}
                <label class="sub">Days
                  <input type="number" min="1" max="365" aria-label="Duration days for {prog.name}" value={entry.durationDays} onchange={(e) => changeBlockDuration(prog, (e.target as HTMLInputElement).value)} />
                </label>
                {#if entry.status === 'active'}
                  <label class="sub">Starts
                    <input type="date" aria-label="Start date for {prog.name}" value={entry.startDate ?? ''} onchange={(e) => changeBlockStart(prog, (e.target as HTMLInputElement).value)} />
                  </label>
                {/if}
              {/if}
            </span>
          </span>
          <span class="plan-actions">
            <button class="btn2" disabled={i === 0} onclick={() => movePlanProgram(prog.id, -1)} aria-label="Move {prog.name} up"><AltArrowUpBold class="app-icon" width="18" height="18" aria-hidden="true" /></button>
            <button class="btn2" disabled={i === included.length - 1} onclick={() => movePlanProgram(prog.id, 1)} aria-label="Move {prog.name} down"><AltArrowDownBold class="app-icon" width="18" height="18" aria-hidden="true" /></button>
            {#if entry?.role === 'block' && entry.status === 'active'}
              <button class="btn" onclick={completeBlockAndAdvance}>Complete &amp; advance</button>
            {/if}
            {#if entry?.role === 'block' && entry.status !== 'active'}
              <button class="btn2" onclick={() => reactivate(prog)}>Make current</button>
            {/if}
            <button class="btn2" disabled={entry?.role === 'foundation' && included.filter((x) => planEntry(plan, x.id)?.role === 'foundation').length <= 1} title={entry?.role === 'foundation' ? 'Plan needs a foundation' : ''} onclick={() => togglePlanProgram(prog)}>Remove</button>
          </span>
        </div>
      {/each}
      <div class="sub">Foundation is always-on; one block trains at a time and the queue chains projected dates from its end. Completing a block keeps all logged history.</div>
    </div>

    <div class="tag" style="margin:18px 2px 10px">All programs &amp; calendars</div>
    <div class="program-grid">
      {#each catalog as prog (prog.id)}
        <div class="card program-card {prog.status === 'coming-soon' ? 'program-soon' : ''}">
          <div class="program-cover" style="background:{prog.gradient}" aria-hidden="true"><img class="mascot" src={programTile(prog.slug).staticSrc} width="480" height="480" loading="lazy" decoding="async" alt="" /></div>
          <div class="tag">{prog.kind === 'calendar' ? 'Calendar' : 'Daily target'}{prog.status === 'coming-soon' ? ' · coming soon' : ''}{planEntry(plan, prog.id) ? ` · ${planEntry(plan, prog.id)?.role === 'foundation' ? 'foundation' : `${planEntry(plan, prog.id)?.status} block`}` : ''}</div>
          <h3>{prog.name}</h3>
          <div class="sub">{prog.description}</div>
          {#if prog.youtube}<div class="sub">{prog.youtube.visibility === 'public-catalog' ? 'Shared catalog playlist' : 'Private playlist'} · {prog.youtube.sessionMinutes} min sessions</div>{/if}
          {#if youtubeUrlFor(prog) && !prog.youtube}<div class="sub">~{youtubeMinutesFor(prog)} min sessions · YouTube</div>{/if}
          <div class="plan-actions">
            <button class="btn2" onclick={() => goPath(programPath(prog.slug))}>Details</button>
            {#if isIncluded(plan, prog.id)}
              {#if current.some((x) => x.id === prog.id)}
                <button class="btn" onclick={() => goPath(activeProgramPath(prog.slug))}>Open</button>
              {/if}
              <button class="btn2" disabled={planEntry(plan, prog.id)?.role === 'foundation' && included.filter((x) => planEntry(plan, x.id)?.role === 'foundation').length <= 1} onclick={() => togglePlanProgram(prog)}>Remove</button>
            {:else if prog.status === 'coming-soon'}
              <button class="btn" onclick={() => togglePlanProgram(prog)}>Queue as block</button>
            {:else}
              <button class="btn" onclick={() => togglePlanProgram(prog)}>Add to plan</button>
            {/if}
          </div>
        </div>
      {/each}
    </div>
  {/if}

  {#if view === 'program' && routeProgram}
    <button class="back" onclick={() => go('programs')}><AltArrowLeftBold class="app-icon" width="1em" height="1em" aria-hidden="true" /> Programs</button>
    <div class="card">
      <div class="program-hero">
        <div class="program-hero-copy">
          <div class="tag">{routeProgram.kind === 'calendar' ? 'Calendar' : 'Daily target'}{routeProgram.status === 'coming-soon' ? ' · coming soon · needs import' : ''}{routeEntry ? ` · ${routeEntry.role === 'foundation' ? 'foundation · always on' : `${routeEntry.status} block · ${routeEntry.durationDays} days · ${entryDates(routeEntry)}`}` : ''}</div>
          <h3>{routeProgram.name}</h3>
          <div class="sub">{routeProgram.description}</div>
          {#if youtubeUrlFor(routeProgram)}
            <div class="row" style="margin-top:10px;flex-wrap:wrap">
              <button class="btn" onclick={() => startYoutube(routeProgram)}>{linkedYoutubeFile(routeProgram) ? 'Play' : 'Start on YouTube'}</button>
              <span class="sub">{linkedYoutubeFile(routeProgram) ? `Linked video: ${linkedYoutubeFile(routeProgram)!.fileName} — plays here.` : `Plays on YouTube; the timer here logs the workout when it completes (~${youtubeMinutesFor(routeProgram)} min).`}</span>
            </div>
          {/if}
          {#if routeProgram.youtube?.items?.length}
            <div class="inv-block">
              <div class="tag">Calendar — {routeProgram.youtube.items.length} videos</div>
              {#each routeProgram.youtube.items as item, i (item.videoId + i)}
                <div class="inv-row"><span class="sub">Day {i + 1}</span><span>{item.title}</span>{#if item.durationSec}<span class="sub">{Math.floor(item.durationSec / 60)}:{String(item.durationSec % 60).padStart(2, '0')}</span>{/if}<a class="btn2" href={watchUrlForItem(routeProgram.youtube!.playlistId, item, i)} target="_blank" rel="noopener noreferrer">Play</a></div>
              {/each}
            </div>
          {/if}
          {#if routeProgram.slug === 'les-mills-combat-hybrid'}
            <div class="inv-block">
              <div class="tag">Inside the videos</div>
              {#each ['upper', 'lower', 'core', 'cardio'] as area (area)}
                {const items = $derived(LESMILLS_EXERCISES.filter((x) => x.focus.includes(area)))}
                {#if items.length}
                  <div class="inv-row"><span class="sub">{area}</span>{#each items as x (x.name)}<span class="chip">{x.name}</span>{/each}</div>
                {/if}
              {/each}
              <div class="sub">Program-level inventory from the curated set — per-track exercise timestamps are being catalogued.</div>
            </div>
          {/if}
        </div>
        <div class="program-cover program-cover-side" style="background:{routeProgram.gradient}" aria-hidden="true"><img class="mascot" src={programTile(routeProgram.slug).staticSrc} width="480" height="480" loading="lazy" decoding="async" alt="" /></div>
      </div>

      {#if routeProgram.slug === 'les-mills-combat-hybrid'}
        <div class="sub" style="margin-top:12px">
          <b>Schedule:</b> 60 days · filler Jan 1–2, rest Jan 3, Week 1 starts Mon Jan 4 2027, rest every Sunday, ends Thu Mar 4 2027.
          Two-track days (e.g. COMBAT 30 + Core Attack) track separately; video plays inside kata from your local folder.
        </div>
        <div class="sub"><b>Today:</b> {dayEntry ? dayEntry.label : 'outside the calendar'} · {lmProgress.done}/{lmProgress.total} tracks completed overall{#if lmProgress.partial > 0} · {lmProgress.partial} partial{/if}</div>
      {:else if routeProgram.slug === 'daily-108'}
        <div class="sub" style="margin-top:12px"><b>Exercises:</b> {DAILY_108.map((e) => `${e.name} ×${e.target}`).join(' · ')} — {DAILY_TARGET_TOTAL} reps a day, planned sets or open mode, variants remembered.</div>
        <div class="sub"><b>Today:</b> {totals.total} / {DAILY_TARGET_TOTAL} reps ({Math.round(totals.percent)}%)</div>
      {:else}
        <div class="sub" style="margin-top:12px">You can queue it as a future block now; it needs import before it can be tracked, so nothing here logs yet.</div>
      {/if}

      {#if planMsg}<div class="sub plan-msg" role="status">{planMsg}</div>{/if}
      <div class="plan-actions" style="margin-top:14px">
        {#if routeIsCurrent}
          <button class="btn" onclick={() => goPath(activeProgramPath(routeProgram.slug))}>Open in {plan.name}</button>
          {#if routeEntry?.role === 'block' && routeEntry.status === 'active'}
            <button class="btn2" onclick={completeBlockAndAdvance}>Complete block &amp; advance</button>
          {/if}
        {:else if routeEntry?.role === 'block' && routeEntry.status !== 'active'}
          <button class="btn" onclick={() => reactivate(routeProgram)}>Make current block</button>
        {:else if !routeEntry}
          <button class="btn" onclick={() => togglePlanProgram(routeProgram)}>{routeProgram.status === 'coming-soon' ? `Queue as ${routeProgram.defaultDurationDays ?? 30}-day block` : `Add to ${plan.name}`}</button>
        {/if}
        {#if routeEntry}
          <button class="btn2" disabled={routeEntry.role === 'foundation' && included.filter((x) => planEntry(plan, x.id)?.role === 'foundation').length <= 1} title={routeEntry.role === 'foundation' ? 'Plan needs a foundation' : ''} onclick={() => togglePlanProgram(routeProgram)}>Remove from plan</button>
        {/if}
      </div>
    </div>
  {/if}

  {#if view === 'activity' && activityPractice}
    <div class="card activity-stage-card">
      <div class="activity-stage">
        <div class="activity-media">
          {#if motionAllowed && !failedAnims.includes(activityPractice.anim)}
            <img class="mascot mascot-anim-img" src={activityPractice.anim} width="480" height="480" loading="lazy" decoding="async" alt="" aria-hidden="true" onerror={() => markAnimFailed(activityPractice!.anim)} />
          {:else}
            <img class="mascot mascot-header-img" src={libraryTile(activityPractice).staticSrc} width="480" height="480" loading="lazy" decoding="async" alt="" aria-hidden="true" />
          {/if}
        </div>
        <div class="activity-controls">
          <div class="tag">Practice · {activityPractice.difficulty}</div>
          <h3>{activityPractice.name}</h3>
          <div class="sub">{activityPractice.cues[0] ?? ''}</div>
          <div class="seg" role="group" aria-label="Practice timer presets" style="margin-top:12px">
            <button class={practiceTimer.presetSec === null ? 'on' : ''} onclick={() => (practiceTimer = setPracticePreset(practiceTimer, null, Date.now()))}>Count up</button>
            {#each [30, 60, 120, 300] as preset (preset)}
              <button class={practiceTimer.presetSec === preset ? 'on' : ''} onclick={() => (practiceTimer = setPracticePreset(practiceTimer, preset, Date.now()))}>{preset < 60 ? `${preset}s` : `${preset / 60} min`}</button>
            {/each}
          </div>
          <button class="btn btn-wide" style="margin-top:12px" onclick={startPractice}>Start practice</button>
          <div class="sub" style="margin-top:8px">Practice runs aren't logged — just keep pace with the animation.</div>
        </div>
      </div>
    </div>
  {:else if view === 'session' && activityPractice}
    <div class="card activity-stage-card fit-h">
      <div class="activity-stage">
        <div class="activity-media">
          {#if motionAllowed && !failedAnims.includes(activityPractice.anim)}
            <img class="mascot mascot-anim-img" src={activityPractice.anim} width="480" height="480" loading="lazy" decoding="async" alt="" aria-hidden="true" onerror={() => markAnimFailed(activityPractice!.anim)} />
          {:else}
            <img class="mascot mascot-header-img" src={libraryTile(activityPractice).staticSrc} width="480" height="480" loading="lazy" decoding="async" alt="" aria-hidden="true" />
          {/if}
        </div>
        <div class="activity-controls">
          <div class="tag">Practice · {activityPractice.name}</div>
          <div class="timer">{formatDuration(practiceRemaining !== null ? practiceRemaining : practiceElapsed)}</div>
          <div class="activity-counter" aria-live="polite">{practiceLoops}</div>
          <div class="sub" style="text-align:center">animation loops counted</div>
          <div class="row" style="justify-content:center;margin-top:14px;flex-wrap:wrap">
            <button class="btn2" onclick={togglePracticeRun}>{practiceTimer.running ? 'Pause' : 'Resume'}</button>
            <button class="btn" onclick={() => goPath(returnPath)}>Stop</button>
          </div>
        </div>
      </div>
    </div>
  {/if}

  {#if view === 'activity' && activityTrack}
    {const track = $derived(activityTrack!)}
    <div class="card fit-h">
      {#snippet trackPreview()}
        <div class="activity-media">
          <img class="mascot mascot-header-img" src={programTile('lesmills-combat-hybrid').staticSrc} width="480" height="480" loading="lazy" decoding="async" alt="" aria-hidden="true" />
        </div>
      {/snippet}
      {#snippet trackSide()}
        <div class="activity-controls">
          {#if trackDisplayTitle(track.track) !== track.track.title}<div class="sub">{trackDisplayTitle(track.track)}</div>{/if}
          {#if track.status === 'partial' && track.partialSession}
            <div class="sub" style="margin-top:8px">
              Partially watched{track.partialSession.completionPct !== undefined ? ` · ${track.partialSession.completionPct}%` : ''} — resume where you stopped, restart, or mark it complete.
            </div>
            {#if track.partialSession.completionPct !== undefined}
              <div class="bar" style="margin-top:8px"><div class="fill" style="width:{track.partialSession.completionPct}%"></div></div>
            {/if}
          {/if}
          {#if track.locked}
            <div class="sub" style="margin-top:8px">Locked until the previous track today is done.</div>
          {:else if track.status === 'partial'}
            <div class="row" style="flex-wrap:wrap;margin-top:12px">
              <button class="btn" onclick={() => trackFromDay(track, 'resume', returnPath)}>Resume</button>
              <button class="btn2" onclick={() => trackFromDay(track, 'restart', returnPath)}>Restart</button>
              <button class="btn2" onclick={() => markTrackComplete(track.partialSession!, track.track)}>Mark complete</button>
            </div>
          {/if}
          <div class="sub" style="margin-top:10px">Video plays from your granted folder when connected; otherwise this runs as a filename timer.</div>
        </div>
      {/snippet}

      <StartSurface
        preview={trackPreview}
        side={trackSide}
        eyebrow={`${formatDay(selectedDate)} · Les Mills Combat`}
        title={track.track.title}
        progressLabel={track.status === 'partial' && track.partialSession?.completionPct !== undefined ? `${track.partialSession.completionPct}% watched` : track.status === 'done' ? 'Done today' : 'Not started'}
        progressPct={track.status === 'partial' ? (track.partialSession?.completionPct ?? 0) : track.status === 'done' ? 100 : 0}
        primaryLabel={track.locked ? null : stageCountdown !== null ? 'Cancel' : track.status === 'partial' ? 'Resume' : 'Start'}
        showCountdown
        countdown={stageCountdown}
        countdownLabel={stageCountdown === null ? 'Ready · Set · Go' : stageCountdown > 6 ? 'Ready…' : stageCountdown > 3 ? 'Set…' : 'Go!'}
        onPrimary={() => {
          if (stageCountdown !== null) cancelStageCountdown();
          else startStageCountdown(() => trackFromDay(track, track.status === 'partial' ? 'resume' : 'start', returnPath));
        }}
      />
    </div>
  {/if}

  {#if view === 'setup'}
    {const def = $derived(DAILY_108[selIdx])}
    {const st = $derived(stateById.get(def.id))}
    <div class="card fit-h">
      {#if def.stages?.length}
        {const stage = $derived(def.stages![setupStage])}
        {#snippet suryaRail()}
          <div class="tag">Stages</div>
          {#each def.stages! as s, i (i)}
            <button class="surya-tab {i === setupStage ? 'on' : ''}" aria-pressed={i === setupStage} onclick={() => (setupStage = i)}>
              <span class="stage-num">{i + 1}</span>
              <span class="surya-tab-name">{s.name}</span>
            </button>
          {/each}
        {/snippet}
        {#snippet suryaPreview()}
          <div class="surya-pose-head">
            <div class="surya-pose-num" aria-hidden="true">{setupStage + 1}<span>/{def.stages!.length}</span></div>
            <div class="surya-pose-titles">
              {#if stage.sanskrit}<h3 class="surya-sanskrit">{stage.sanskrit}</h3>{/if}
              <div class="surya-english">{stage.name}</div>
              <p class="surya-pose-cue">{stage.cue}</p>
              {#if stage.leadLeg}
                <div class="surya-lead">Lead with the {leadLegForRound(1)} leg this round — alternate each round.</div>
              {/if}
            </div>
            <span class="surya-breath breath-{stage.breath}">{stage.breath}</span>
          </div>
          <div class="activity-media surya-anim">
            {#if motionAllowed && !failedAnims.includes(stageAnimUrl(def.id, stage))}
              <img class="mascot mascot-anim-img" src={stageAnimUrl(def.id, stage)} width="480" height="480" loading="lazy" decoding="async" alt="" aria-hidden="true" onerror={() => markAnimFailed(stageAnimUrl(def.id, stage))} />
            {:else}
              <img class="mascot mascot-header-img" src={exerciseTile(def.id, '').staticSrc} width="480" height="480" loading="lazy" decoding="async" alt="" aria-hidden="true" />
            {/if}
          </div>
          <div class="row surya-navrow">
            <button class="btn2" onclick={() => (setupStage = (setupStage + def.stages!.length - 1) % def.stages!.length)} aria-label="Previous stage"><AltArrowLeftBold class="app-icon" width="1em" height="1em" aria-hidden="true" /> Prev</button>
            <span class="sub">{setupStage + 1} of {def.stages!.length}</span>
            <button class="btn2" onclick={() => (setupStage = (setupStage + 1) % def.stages!.length)} aria-label="Next stage">Next <AltArrowRightBold class="app-icon" width="18" height="18" aria-hidden="true" /></button>
          </div>
        {/snippet}
        {#snippet suryaSide()}
          <div class="row" style="margin:16px 0 4px">
            <span><b>Target reps</b></span>
            <div class="step">
              <button onclick={() => (planTotal = Math.max(1, planTotal - 1))} aria-label="Fewer target reps">−</button>
              <span class="big">{planTotal}</span>
              <button onclick={() => (planTotal += 1)} aria-label="More target reps">+</button>
            </div>
          </div>
        {/snippet}

        <StartSurface
          rail={suryaRail}
          preview={suryaPreview}
          side={suryaSide}
          showCountdown={true}
          countdown={stageCountdown}
          countdownLabel={stageCountdown === null ? 'Ready · Set · Go' : stageCountdown > 6 ? 'Ready…' : stageCountdown > 3 ? 'Set…' : 'Go!'}
          progressLabel={`${totals.perExercise[def.id] ?? 0} / ${def.target} today · ${Math.max(0, def.target - (totals.perExercise[def.id] ?? 0))} to go`}
          progressPct={((totals.perExercise[def.id] ?? 0) / def.target) * 100}
          primaryLabel={stageCountdown !== null ? 'Cancel' : 'Start'}
          onPrimary={() => startStageCountdown()}
          hint="10-second countdown, then the stages flow."
        />
      {:else}
      {#snippet singlePreview()}
        <div class="activity-media">
          {#if motionAllowed && animFor(def.id, st?.variant ?? def.defaultVariant) && !failedAnims.includes(animFor(def.id, st?.variant ?? def.defaultVariant) ?? '')}
            <img class="mascot mascot-anim-img" src={animFor(def.id, st?.variant ?? def.defaultVariant)} width="480" height="480" loading="lazy" decoding="async" alt="" aria-hidden="true" onerror={() => markAnimFailed(animFor(def.id, st?.variant ?? def.defaultVariant))} />
          {:else}
            <img class="mascot mascot-header-img" src={exerciseTile(def.id, st?.variant ?? def.defaultVariant).staticSrc} width="480" height="480" loading="lazy" decoding="async" alt="" aria-hidden="true" />
          {/if}
        </div>
        <div class="sub" style="text-align:center">{splitLoad(st?.variant, def.defaultVariant).form}</div>
      {/snippet}
      {#snippet singleSide()}
        <div class="activity-controls">
      {#if def.id === 'abs'}
        <div class="sub" style="margin:12px 0 8px">Pick a move — mirror Lin &amp; Shao. All count toward the same 108.</div>
        <div class="abs-grid" role="group" aria-label="Abs options">
          {#each def.variants as v (v)}
            {const selected = $derived(splitLoad(st?.variant, def.defaultVariant).form === v)}
            {const tile = $derived(absVariantTile(v))}
            {const src = $derived(tile.animSrc)}
            <button
              class="abs-tile {selected ? 'on' : ''}"
              aria-pressed={selected}
              onclick={() => setVariant(v)}
              onmouseenter={() => motionAllowed && (hoverAbsVariant = v)}
              onmouseleave={() => hoverAbsVariant === v && (hoverAbsVariant = null)}
              onfocus={() => motionAllowed && (hoverAbsVariant = v)}
              onblur={() => hoverAbsVariant === v && (hoverAbsVariant = null)}
            >
              <span class="abs-tile-media" style="--tile-tint:var(--{tile.tint})" aria-hidden="true">
                {#if motionAllowed && src && (selected || hoverAbsVariant === v) && !failedAnims.includes(src)}
                  <img class="mascot abs-tile-img" {src} width="256" height="256" loading="lazy" decoding="async" alt="" onerror={() => markAnimFailed(src)} />
                {:else}
                  <img class="mascot tile-static-img" src={tile.staticSrc} width="480" height="480" loading="lazy" decoding="async" alt="" />
                {/if}
              </span>
              <span class="abs-tile-name">{v}</span>
              {#if v === 'Horse stance (kiba-dachi)'}<span class="abs-tile-note">each punch = 1 rep</span>{/if}
            </button>
          {/each}
        </div>
        {#if splitLoad(st?.variant, def.defaultVariant).form === 'Horse stance (kiba-dachi)'}
          <div class="sub">Horse stance is rep-based: hold the stance, each punch counts as 1 rep.</div>
        {/if}
      {:else if !def.stages?.length}
        <div>
          {#each def.variants as v (v)}
            <button class="chip {splitLoad(st?.variant, def.defaultVariant).form === v ? 'on' : ''}" aria-pressed={splitLoad(st?.variant, def.defaultVariant).form === v} onclick={() => setVariant(v)}>{v}</button>
          {/each}
        </div>
      {/if}

      {#if !def.stages?.length}
        <div class="sub" style="margin:14px 0 6px"><b>Weights / resistance</b></div>
        <div role="group" aria-label="Weights and resistance">
          {#each LOAD_OPTIONS as l (l)}
            <button class="chip {selLoad === l ? 'on' : ''}" aria-pressed={selLoad === l} onclick={() => setLoad(l)}>{l}</button>
          {/each}
        </div>
      {/if}

      <div class="row" style="margin:18px 0 6px">
        <span><b>Target reps</b></span>
        <div class="step">
          <button onclick={() => (planTotal = Math.max(1, planTotal - 1))} aria-label="Fewer target reps">−</button>
          <span class="big">{planTotal}</span>
          <button onclick={() => (planTotal += 1)} aria-label="More target reps">+</button>
        </div>
      </div>
        </div>
      {/snippet}

      <StartSurface
        preview={singlePreview}
        side={singleSide}
        eyebrow="New session"
        title={def.name}
        progressLabel={`${totals.perExercise[def.id] ?? 0} / ${def.target} today · ${Math.max(0, def.target - (totals.perExercise[def.id] ?? 0))} to go`}
        progressPct={((totals.perExercise[def.id] ?? 0) / def.target) * 100}
        primaryLabel={stageCountdown !== null ? 'Cancel' : 'Start'}
        showCountdown
        countdown={stageCountdown}
        countdownLabel={stageCountdown === null ? 'Ready · Set · Go' : stageCountdown > 6 ? 'Ready…' : stageCountdown > 3 ? 'Set…' : 'Go!'}
        onPrimary={() => {
          if (stageCountdown !== null) cancelStageCountdown();
          else startStageCountdown(startExercise);
        }}
        hint="One set is however many you do between Start and Stop — stop, correct the count, repeat or done."
      />
      {/if}
    </div>
  {/if}

  {#if view === 'session' && active && active.kind === 'lesmills' && active.track}
    <!-- Immersive video stage: overlay controls auto-hide while playing,
         stay while paused. Tap video toggles overlay; center button and
         Space/k pause/resume video + session timer together. -->
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
    <div
      class="stage {overlayVisible ? '' : 'controls-hidden'}"
      bind:this={stageEl}
      role="region"
      aria-label="Les Mills video session: {active.title}"
      tabindex="0"
      onclick={onStageTap}
      onmousemove={onStageActivity}
      ontouchstart={onStageActivity}
      onkeydown={onStageKey}
    >
      {#if videoUrl}
        <!-- svelte-ignore a11y_media_has_caption -->
        <video
          class="stage-video"
          bind:this={videoEl}
          src={videoUrl}
          playsinline
          muted={videoMuted}
          onloadedmetadata={onVideoMeta}
          ontimeupdate={() => videoEl && (videoTime = videoEl.currentTime)}
          ondurationchange={() => videoEl && (videoDuration = Number.isFinite(videoEl.duration) ? videoEl.duration : 0)}
          onpause={onVideoPause}
          onplay={onVideoPlay}
          onended={onVideoEnded}
        ></video>
      {:else}
        <div class="stage-fallback">
          <div class="stage-fallback-title">{active.title}</div>
          {#if trackDisplayTitle(active.track) !== active.track.title}<div class="video-file" style="color:#ccc">{trackDisplayTitle(active.track)}</div>{/if}
          {#if externalYt}
            <div style="color:#ccc;font-size:13px;max-width:420px;text-align:center">Playing on YouTube — typical session {Math.round(externalYt.expectedSec / 60)} min. When the timer completes, this workout is marked complete.</div>
            <div class="row" style="flex-wrap:wrap;justify-content:center">
              <a class="btn2" href={externalYt.url} target="_blank" rel="noopener noreferrer">Open YouTube</a>
            </div>
          {:else}
            <div style="color:#aaa;font-size:13px">{videoMsg || 'Loading video…'}</div>
            <div class="row" style="flex-wrap:wrap;justify-content:center">
              {#if folderState === 'none'}
                <button class="btn2" onclick={grantFolder}>Grant video folder</button>
              {:else if folderState === 'needs-permission'}
                <button class="btn2" onclick={reconnectFolder}>Reconnect video folder</button>
              {/if}
              <button class="btn2" onclick={() => videoFileInput?.click()}>Pick video file</button>
            </div>
          {/if}
          <div style="color:#888;font-size:12px">Or play it separately — timer still tracks.</div>
        </div>
        <input type="file" accept="video/*" bind:this={videoFileInput} onchange={onPickVideoFile} style="display:none" />
      {/if}

      <div class="overlay {overlayVisible ? 'visible' : ''}" aria-hidden={!overlayVisible}>
        <div class="ov-top">
          <div class="ov-title">
            <b>{active.title}</b>
            <span>started {formatClock(active.startTs)}</span>
          </div>
          <div class="ov-chip" title="Session time (pauses excluded)">
            {formatDuration(elapsed)}{active.pauses.length ? ` · ${active.pauses.length} pause${active.pauses.length > 1 ? 's' : ''}` : ''}
          </div>
        </div>

        <button
          class="ov-center"
          onclick={togglePlay}
          aria-label={active.running ? 'Pause video and session timer' : 'Play video and resume session timer'}
          tabindex={overlayVisible ? 0 : -1}
        >
          <span class="ov-center-icon">{#if active.running}<PauseBold class="app-icon" width="34" height="34" aria-hidden="true" />{:else}<PlayBold class="app-icon" width="34" height="34" aria-hidden="true" />{/if}</span>
          {#if !active.running}<span class="ov-paused">Paused</span>{/if}
        </button>

        <div class="ov-bottom">
          {#if videoUrl}
            <input
              class="ov-seek"
              type="range"
              min="0"
              max={videoDuration || 0}
              step="0.1"
              value={videoTime}
              oninput={onSeek}
              aria-label="Video position"
              tabindex={overlayVisible ? 0 : -1}
            />
          {/if}
          <div class="ov-bar">
            <span class="ov-chip">
              {videoUrl ? `${formatDuration(videoTime)} / ${formatDuration(videoDuration)}` : formatDuration(elapsed)}
            </span>
            <span class="ov-actions">
              {#if videoUrl}
                <button class="ov-btn" onclick={() => { videoMuted = !videoMuted; if (videoEl) videoEl.muted = videoMuted; }} aria-label={videoMuted ? 'Unmute' : 'Mute'} tabindex={overlayVisible ? 0 : -1}>{#if videoMuted}<VolumeCrossBold class="app-icon" width="20" height="20" aria-hidden="true" />{:else}<VolumeLoudBold class="app-icon" width="20" height="20" aria-hidden="true" />{/if}</button>
                <button class="ov-btn" onclick={toggleFullscreen} aria-label="Toggle fullscreen" tabindex={overlayVisible ? 0 : -1}><FullScreenBold class="app-icon" width="20" height="20" aria-hidden="true" /></button>
              {/if}
              <button class="ov-btn ov-discard" onclick={discard} tabindex={overlayVisible ? 0 : -1}>Discard</button>
              <button class="btn ov-stop" onclick={stopLesMills} tabindex={overlayVisible ? 0 : -1}>Stop &amp; log</button>
            </span>
          </div>
        </div>
      </div>
    </div>
    <div class="note">Tap video for controls · Space/k pause · f fullscreen · pausing tags a session pause</div>
  {/if}

  {#if view === 'session' && active && active.kind === 'daily108'}
    <div class="card activity-stage-card">
      <div class="activity-stage">
        <div class="activity-media {(stagePos ? stagePos.phase === 'gap' : cadencePos?.phase !== 'anim') ? 'is-gap' : ''}">
          {#if active.exerciseId && motionAllowed && sessionAnim && !failedAnims.includes(sessionAnim)}
            <img class="mascot mascot-anim-img" src={sessionAnim} width="480" height="480" loading="lazy" decoding="async" alt="" aria-hidden="true" onerror={() => markAnimFailed(sessionAnim)} />
          {:else if active.exerciseId}
            <img class="mascot mascot-header-img" src={exerciseTile(active.exerciseId, active.variant).staticSrc} width="480" height="480" loading="lazy" decoding="async" alt="" aria-hidden="true" />
          {/if}
          {#if stagePos && stagePos.phase === 'gap'}
            <div class="activity-gap-badge">Breather · {Math.ceil(stagePos.secLeft)}s</div>
          {:else if cadencePos && cadencePos.phase !== 'anim'}
            <div class="activity-gap-badge">{cadencePos.phase === 'rest' ? 'Set rest' : 'Pause'} · {Math.ceil(cadencePos.secLeft)}s</div>
          {/if}
        </div>
        <div class="activity-controls">
          <div class="tag">
            {active.mode === 'open' ? 'Open session' : 'Planned session'}
            · started {formatClock(active.startTs)}
          </div>
          <h3>{active.title}</h3>
          <div class="sub">{active.variant}{active.variant === 'Horse stance (kiba-dachi)' ? ' · each punch = 1 rep' : ''}</div>
          <div class="timer">{formatDuration(elapsed)}</div>

          {#if stagePos && activeStage}
            <div class="activity-counter" aria-live="polite">{stagePos.stageIdx + 1}<span class="sub">/{activeStages?.length ?? '–'} · round {stagePos.cycles + 1}</span></div>
            {#if activeStage.sanskrit}<div class="surya-sanskrit" style="text-align:center">{activeStage.sanskrit}</div>{/if}
            <div class="surya-english" style="text-align:center">{activeStage.name}</div>
            <div class="surya-cue" style="text-align:center">{activeStage.cue}</div>
            {#if activeStage.leadLeg}
              <div class="surya-lead" style="text-align:center">Lead with the {leadLegForRound(stagePos.cycles + 1)} leg this round.</div>
            {/if}
            <div class="sub" style="text-align:center;margin-top:6px">
              <span class="surya-breath breath-{activeStage.breath}">{activeStage.breath}</span>
            </div>
            <div class="sub" style="text-align:center;margin-top:6px">
              {stagePos.cycles} full round{stagePos.cycles === 1 ? '' : 's'} counted · keep pace with the stages
            </div>
          {:else if cadencePos}
            <div class="activity-counter" aria-live="polite">{cadencePos.reps}</div>
            <div class="sub" style="text-align:center">
              {#if active.mode === 'planned'}
                Set {cadencePos.setIndex + 1} · rep {Math.min(cadencePos.repInSet + 1, active.planReps ?? cadencePos.repInSet + 1)} of {active.planReps ?? '–'} · counted by animation loops
              {:else}
                counted by animation loops · {Math.max(0, (activeDef?.target ?? 108) - (totals.perExercise[active.exerciseId ?? ''] ?? 0) - cadencePos.reps)} remaining of {activeDef?.target ?? 108}
              {/if}
            </div>
          {/if}

          <div class="row" style="justify-content:center;margin-top:14px;flex-wrap:wrap">
            <button class="btn2" onclick={() => pauseResume()}>{active.running ? 'Pause' : 'Resume'}</button>
            <button class="btn" onclick={stopExercise}>Stop</button>
            <button class="btn2" onclick={discard}>Discard</button>
          </div>
          {#if active.pauses.length > 0}
            <div class="note">{active.pauses.length} pause(s) tagged</div>
          {/if}
        </div>
      </div>
    </div>
  {/if}

  {#if view === 'correct' && active}
    <div class="card">
      <div class="tag">Session stopped · {formatClock(active.startTs)}–{formatClock(active.endTs ?? Date.now())}</div>
      <h3>{active.title} — how many did you do?</h3>
      <div class="sub">Correct if needed — this bout is one set; pacing learns from your correction.</div>

      <div class="row" style="justify-content:center;margin:18px 0">
        <div class="step">
          <button onclick={() => (correctReps = Math.max(0, correctReps - 1))} aria-label="Fewer reps">−</button>
          <span class="big" style="font-size:44px;min-width:96px">{correctReps}</span>
          <button onclick={() => (correctReps += 1)} aria-label="More reps">+</button>
        </div>
      </div>

      <div class="sub" style="text-align:center;margin-bottom:12px">
        Day total becomes {(totals.perExercise[active.exerciseId ?? ''] ?? 0) + correctReps} / {activeDef?.target ?? 108}
      </div>
      {#if (totals.perExercise[active.exerciseId ?? ''] ?? 0) + correctReps < (activeDef?.target ?? 108)}
        <button class="btn btn-wide" onclick={() => logExercise(true)}>Repeat — another set</button>
        <button class="btn2 btn-wide" style="margin-top:8px" onclick={() => logExercise(false)}>Done</button>
      {:else}
        <button class="btn btn-wide" onclick={() => logExercise(false)}>Done</button>
      {/if}
      <button class="btn2 btn-wide" style="margin-top:8px" onclick={discard}>Discard instead</button>
    </div>
  {/if}

  {#if view === 'stopconfirm' && active && stopInfo}
    <div class="card">
      <div class="tag">{active.title} · stopped early</div>
      {#if stopInfo.hasVideo}
        <h3>{stopInfo.pct !== null ? `${Math.round(stopInfo.pct)}% watched` : 'Position unknown'}</h3>
        <div class="sub">
          At {formatDuration(stopInfo.positionSec)}{stopInfo.durationSec > 0 ? ` of ${formatDuration(stopInfo.durationSec)}` : ''}.
          The workout isn't finished yet — save it as partial and resume later,
          or mark it complete if only trainer advice/credits remain
          (kata will remember this spot as the workout's end for this video).
        </div>
      {:else}
        <h3>Did you finish the workout?</h3>
        <div class="sub">No video position to check (timer-only session), so kata can't tell.</div>
      {/if}
      <button class="btn btn-wide" style="margin-top:16px" onclick={() => confirmStop('partial')}>
        {stopInfo.hasVideo ? 'Resume later — save partial' : 'Partial — resume later'}
      </button>
      <button class="btn2 btn-wide" style="margin-top:8px" onclick={() => confirmStop('complete')}>
        {stopInfo.hasVideo ? 'Mark complete anyway' : 'Completed'}
      </button>
      <button class="btn2 btn-wide" style="margin-top:8px" onclick={() => confirmStop('continue')}>
        Continue watching
      </button>
      <button class="btn2 btn-wide btn-danger" style="margin-top:8px" onclick={() => confirmStop('discard')}>
        Discard session
      </button>
    </div>
  {/if}

  {#if view === 'edit' && editing}
    <button class="back" onclick={() => { editing = null; go('history'); }}><AltArrowLeftBold class="app-icon" width="1em" height="1em" aria-hidden="true" /> History</button>
    <div class="card">
      <div class="tag">Edit session</div>
      <h3>{editing.title}</h3>
      {#if editing.kind === 'lesmills' && editing.videoFile}
        <div class="video-file">{editing.videoFile}</div>
      {/if}
      {#if editError}<div class="err" style="margin-top:8px">{editError}</div>{/if}

      <label class="field"><span>Day</span>
        <input type="date" bind:value={editDay} />
      </label>
      <label class="field"><span>Start</span>
        <input type="datetime-local" bind:value={editStart} />
      </label>
      <label class="field"><span>End</span>
        <input type="datetime-local" bind:value={editEnd} />
      </label>
      <label class="field"><span>Status</span>
        <select bind:value={editStatus}>
          <option value="completed">Completed</option>
          <option value="partial">Partial</option>
        </select>
      </label>

      {#if editing.kind === 'daily108'}
        <label class="field"><span>Reps</span>
          <input type="number" min="0" bind:value={editReps} />
        </label>
        <label class="field"><span>Sets</span>
          <input type="number" min="0" bind:value={editSets} />
        </label>
        <label class="field"><span>Variant</span>
          <select bind:value={editVariant}>
            {#each DAILY_108.find((e) => e.id === editing?.exerciseId)?.variants ?? [] as v (v)}
              <option value={v}>{v}</option>
            {/each}
          </select>
        </label>
        <label class="field"><span>Mode</span>
          <select bind:value={editMode}>
            <option value="planned">Planned sets</option>
            <option value="open">Open · capacity</option>
          </select>
        </label>
      {:else}
        <label class="field"><span>Video position (seconds){editing.videoDurationSec ? ` of ${editing.videoDurationSec}` : ''}</span>
          <input type="number" min="0" bind:value={editPositionSec} />
        </label>
        <label class="field"><span>Learned content end (seconds, empty = clear)</span>
          <input type="number" min="0" placeholder="e.g. 1580" bind:value={editContentEndSec} />
        </label>
        <div class="sub">Content end is where the workout finishes and trainer advice/credits begin; future sessions of this video count complete from there.</div>
      {/if}

      <label class="field"><span>Notes</span>
        <textarea rows="3" bind:value={editNotes} placeholder="Optional"></textarea>
      </label>

      <button class="btn btn-wide" style="margin-top:14px" onclick={saveEdit}>Save changes</button>
      <button class="btn2 btn-wide" style="margin-top:8px" onclick={() => { editing = null; go('history'); }}>Cancel</button>
    </div>
  {/if}

  {#if view === 'fitTest'}
    <FitTest today={todayKey} {selectedDate} checkIns={fitCheckIns} settings={fitSettings} sexBase={sexBase} units={profile?.units} onUnitsChange={setProfileUnits} onChange={onFitChange} onSyncNow={syncNowForFitTest} />
  {/if}

  {#if view === 'diet'}
    <Diet today={todayKey} {selectedDate} settings={dietSettings} templates={mealTemplates} logs={dietLogs} onChange={onDietChange} />
  {/if}

  {#if view === 'progress'}
    <div class="progress-grid">
    <div class="card avatar-card">
      <div class="tag">My Chibi · avatar progression</div>
      <h3>Your chibi, <em>leveling up</em></h3>
      <div class="sub">A shareable little you — abs, stealth abs, or abs-in-progress. Every stage is a good stage; this just makes the journey visible (and cuter than a mirror selfie).</div>

      <div class="seg" role="group" aria-label="Choose your chibi base">
        <button class={avatar.base === 'lin' ? 'on' : ''} aria-pressed={avatar.base === 'lin'} onclick={() => chooseAvatarBase('lin')}>Lin</button>
        <button class={avatar.base === 'shao' ? 'on' : ''} aria-pressed={avatar.base === 'shao'} onclick={() => chooseAvatarBase('shao')}>Shao</button>
        <button class={avatar.base === 'photo' ? 'on' : ''} aria-pressed={avatar.base === 'photo'} onclick={() => chooseAvatarBase('photo')}><CameraBold class="app-icon" width="1em" height="1em" aria-hidden="true" /> My photo</button>
      </div>

      <div class="avatar-stage-row">
        <div class="avatar-stage-wrap {avatarCelebrate ? 'celebrate' : ''}" role="img" aria-label="My Chibi at stage {avatarStage}, {avatarStageInfo.name}">
          {#each AVATAR_STAGES as st (st.stage)}
            <img
              class="avatar-stage-img {st.stage === avatarStage ? 'on' : ''}"
              style="transform: scale({0.92 + st.stage * 0.02})"
              src={avatarSrc(avatarDisplayBase, st.stage)}
              width="178" height="520" loading="lazy" decoding="async" alt="" aria-hidden="true"
            />
          {/each}
          {#if avatarCelebrate}<div class="avatar-celebrate-badge" aria-hidden="true"><ConfettiBold class="app-icon" width="1em" height="1em" aria-hidden="true" /> Stage up!</div>{/if}
        </div>
        <div class="avatar-stage-copy">
          <div class="avatar-stage-name">Stage {avatarStage} · {avatarStageInfo.name}</div>
          <div class="sub">{avatarStageInfo.blurb}</div>
          {#if avatarActiveDays > 0 || avatarStreak > 1 || (avatarWeightChangeKg !== null && Math.abs(avatarWeightChangeKg) >= 0.05)}
            <div class="avatar-stats">
              {#if avatarActiveDays > 0}<span>{avatarActiveDays} active day{avatarActiveDays === 1 ? '' : 's'}</span>{/if}
              {#if avatarStreak > 1}<span><FireBold class="app-icon" width="1em" height="1em" aria-hidden="true" /> {avatarStreak}-day streak</span>{/if}
              {#if avatarWeightChangeKg !== null && Math.abs(avatarWeightChangeKg) >= 0.05}
                <span>{avatarWeightChangeKg > 0 ? '+' : ''}{(avatarWeightChangeKg * 2.20462).toFixed(1)} lb so far</span>
              {/if}
            </div>
          {/if}
          {#if avatar.base === 'photo'}
            <div class="avatar-photo-box">
              {#if avatarPhotoUrl}
                <img class="avatar-photo-preview" src={avatarPhotoUrl} alt="Your private reference selfie, stored only on this device" />
              {/if}
              <div class="sub"><LockBold class="app-icon" width="1em" height="1em" aria-hidden="true" /> AI chibi conversion coming — your photo never leaves this device. For now it stays a private reference while you pick the closest stage; the {avatarDisplayBase === 'lin' ? 'Lin' : 'Shao'} art stands in for you.</div>
              <div class="avatar-photo-actions">
                <button class="btn2" onclick={() => avatarPhotoInput?.click()}>{avatarPhotoUrl ? 'Change photo' : 'Add my photo'}</button>
                {#if avatarPhotoUrl}<button class="btn2 btn-danger" onclick={removeAvatarPhoto}>Remove photo</button>{/if}
              </div>
              {#if avatarPhotoUrl}
                <div class="sub">Stand-in chibi:
                  <button class="chip {avatar.chibiBase === 'lin' ? 'on' : ''}" onclick={() => persistAvatar({ chibiBase: 'lin' })}>Lin</button>
                  <button class="chip {avatar.chibiBase === 'shao' ? 'on' : ''}" onclick={() => persistAvatar({ chibiBase: 'shao' })}>Shao</button>
                </div>
              {/if}
            </div>
          {/if}
        </div>
      </div>
      <input type="file" accept="image/*" bind:this={avatarPhotoInput} onchange={onAvatarPhotoFile} style="display:none" aria-label="Choose a reference selfie" />

      <label class="avatar-slider-label" for="avatar-stage-slider">Your stage — pick what feels true today</label>
      <input
        id="avatar-stage-slider" class="avatar-slider" type="range" min="1" max="5" step="1"
        value={avatarStage} oninput={(e) => setAvatarStage(Number((e.target as HTMLInputElement).value))}
        aria-valuetext="Stage {avatarStage}, {avatarStageInfo.name}"
      />
      <div class="avatar-stage-dots" role="group" aria-label="Jump to a stage">
        {#each AVATAR_STAGES as st (st.stage)}
          <button class="avatar-dot {st.stage === avatarStage ? 'on' : ''}" aria-pressed={st.stage === avatarStage} title={st.name} onclick={() => setAvatarStage(st.stage)}>{st.stage}</button>
        {/each}
      </div>

      <div class="avatar-weights">
        <div class="sub"><b>Auto-suggest from weight</b> — set a start and goal, and kata interpolates your stage from your latest weight entry. Your slider always wins.</div>
        <div class="row" style="margin-top:10px;flex-wrap:wrap">
          <input type="number" inputmode="decimal" placeholder="Start ({weightUnit})" bind:value={startWeightInput} aria-label="Start weight" style="flex:1;min-width:100px" />
          <input type="number" inputmode="decimal" placeholder="Goal ({weightUnit})" bind:value={goalWeightInput} aria-label="Goal weight" style="flex:1;min-width:100px" />
          <div class="seg" style="margin:0">
            <button class={weightUnit === 'lb' ? 'on' : ''} onclick={() => setWeightUnit('lb')}>lb</button>
            <button class={weightUnit === 'kg' ? 'on' : ''} onclick={() => setWeightUnit('kg')}>kg</button>
          </div>
          <button class="btn2" onclick={saveAvatarWeights}>Save</button>
        </div>
        {#if suggestedAvatarStage !== null}
          <div class="sub" style="margin-top:8px">
            Suggested from your weight{fitScoreData ? ` + Fit Score ${fitScoreData.score}` : ''}: <b>Stage {suggestedAvatarStage} · {stageInfo(suggestedAvatarStage).name}</b>
            {#if suggestedAvatarStage !== avatarStage}
              <button class="linklike" onclick={useSuggestedStage}>Use suggested stage</button>
            {:else}
              — matches your chibi. 
            {/if}
            {#if avatar.manualOverride}<br />Manual override is on, so suggestions won’t move your chibi until you tap “Use suggested stage”.{/if}
          </div>
        {:else if avatar.startWeightKg && avatar.goalWeightKg && !latestWeightKg}
          <div class="sub" style="margin-top:8px">Add a weight entry below and the suggestion appears here.</div>
        {/if}
        <label class="avatar-auto">
          <input type="checkbox" checked={avatar.autoApply} onchange={toggleAvatarAutoApply} />
          <span>Apply suggested stage automatically when I log weight</span>
        </label>
      </div>

      <div class="row" style="margin-top:14px;flex-wrap:wrap">
        <input type="text" placeholder="Snapshot note (optional)" bind:value={snapshotNote} aria-label="Snapshot note" style="flex:1;min-width:160px" />
        <button class="btn" onclick={addAvatarSnapshot}><CameraBold class="app-icon" width="1em" height="1em" aria-hidden="true" /> Snapshot</button>
        <button class="btn2" onclick={shareAvatarCard}>Share card</button>
      </div>
      <div class="sub" style="margin-top:6px">Snapshots save stage + latest weight for {formatDay(selectedDate)}. The share card shows your chibi and stats — never your photo.</div>
      {#if avatarShareMsg}<div class="sub" role="status" style="margin-top:6px">{avatarShareMsg}</div>{/if}

      {#if avatarSnapshots.length > 0}
        <div class="avatar-timeline" aria-label="My Chibi snapshot timeline">
          {#each avatarSnapshots as snap (snap.id)}
            <div class="avatar-snap">
              <img src={avatarSrc(snap.base, snap.stage)} width="178" height="520" loading="lazy" decoding="async" alt="" aria-hidden="true" />
              <div class="avatar-snap-stage">Stage {snap.stage}</div>
              <div class="avatar-snap-date">{formatDay(snap.day)}</div>
              {#if snap.weightKg}<div class="avatar-snap-date">{(snap.weightKg * 2.20462).toFixed(1)} lb</div>{/if}
              {#if snap.note}<div class="avatar-snap-note">“{snap.note}”</div>{/if}
              <button class="avatar-snap-delete" aria-label="Delete snapshot from {formatDay(snap.day)}" onclick={() => deleteAvatarSnapshot(snap.id)}><CloseBold class="app-icon" width="18" height="18" aria-hidden="true" /></button>
            </div>
          {/each}
        </div>
      {:else}
        <div class="sub" style="margin-top:10px">No snapshots yet — take one today and future-you gets a before picture worth framing. <GalleryBold class="app-icon" width="1em" height="1em" aria-hidden="true" /></div>
      {/if}
    </div>

    <div class="card state-{fitDue.due ? 'partial' : 'done'}">
      <div class="tag">Weekly Fit Test {#if fitDue.due}· due{:else}· <CheckBold class="app-icon" width="1em" height="1em" aria-hidden="true" /> done this week{/if}</div>
      <h3>{fitScoreData ? `Fit Score ${fitScoreData.score}` : fitCheckIns.length === 1 ? 'Baseline set' : 'No check-ins yet'}</h3>
      <div class="sub">
        {#if fitScoreData}
          50 = your first check-in; above 50 is improving across {fitScoreData.metricsUsed.length} metrics.
        {:else}
          Measurements + timed tests weekly — body composition, waist, push-ups, plank and more.
        {/if}
        {#if fitDue.streak > 0} <FireBold class="app-icon" width="1em" height="1em" aria-hidden="true" /> {fitDue.streak}-week streak.{/if}
        {fitDue.due ? `Due ${formatDay(fitDue.dueDate)}.` : `Next due ${formatDay(fitDue.dueDate)}.`}
      </div>
      <a class="btn btn-wide diet-open" style="margin-top:12px;justify-content:center" href="/fit-test">{fitDue.due ? 'Start check-in' : 'Open Fit Test'}</a>
    </div>

    <div class="card">
      <div class="tag">Diet · OMAD</div>
      <h3>{dietWeek.loggedDays ? `${dietWeek.onTrackPercent}% on track this week` : 'One meal, done well'}</h3>
      <div class="sub">
        {dietWeek.kept} OMAD kept · {dietWeek.window} in window · {dietWeek.offPlan} off-plan (last 7 days).
        Simple A/B/C/D rotation, fasting countdown, shopping list.
      </div>
      <a class="btn2 btn-wide diet-open" style="margin-top:12px;justify-content:center" href="/diet">Open diet planner</a>
    </div>

    <div class="card">
      <div class="tag">Daily 108 · last 42 days</div>
      <h3>Showing <em>up</em></h3>
      <div class="sub">Darker = closer to 648. Partial days still count. Tap a day to view it.</div>
      {#if sessions.length === 0}
        <div class="mascot-note mascot-note-large">
          <img class="mascot mascot-note-img" src={assetUrl('lin.webp')} width="480" height="480" loading="lazy" decoding="async" alt="" aria-hidden="true" />
          <span class="sub">Lin is keeping your spot warm — your first session will light this up.</span>
        </div>
      {/if}
      <div class="heat" style="margin-top:12px">
        {#each heatDays as d (d)}
          {const pct = $derived(dayTotals(sessions, d).percent)}
          <button
            class="cell {d === selectedDate ? 'today' : ''}"
            title="{formatDay(d)} · {Math.round(pct)}%"
            style={pct > 0 ? `background:rgba(99,102,241,${0.18 + Math.min(100, pct) / 130});color:var(--text)` : ''}
            onclick={() => { selectedDate = d; go('today'); }}
          >
            {Number(d.slice(8))}
          </button>
        {/each}
      </div>
    </div>

    <div class="card">
      <div class="tag">Les Mills Combat</div>
      <h3>{lmProgress.done} / {lmProgress.total} tracks done</h3>
      <div class="bar"><div class="fill" style="width:{lmProgress.total ? (lmProgress.done / lmProgress.total) * 100 : 0}%"></div></div>
      <div class="sub">Filler Jan 1–2, Week 1 starts Mon Jan 4, ends Thu Mar 4, 2027.{lmProgress.partial > 0 ? ` ${lmProgress.partial} partial session(s) to resume.` : ''}</div>
    </div>

    <div class="card">
      <div class="tag">Weight</div>
      <h3>Manual entry</h3>
      <div class="sub">For {formatDay(selectedDate)}. Renpho via Apple Health comes with the native companion.</div>
      <div class="row" style="margin-top:12px;flex-wrap:wrap">
        <input type="number" inputmode="decimal" placeholder="Weight" bind:value={weightInput} style="flex:1;min-width:110px" />
        <div class="seg" style="margin:0">
          <button class={weightUnit === 'lb' ? 'on' : ''} onclick={() => setWeightUnit('lb')}>lb</button>
          <button class={weightUnit === 'kg' ? 'on' : ''} onclick={() => setWeightUnit('kg')}>kg</button>
        </div>
        <button class="btn" onclick={addWeight}>Save</button>
      </div>
      {#each weights.slice(0, 10) as w (w.id)}
        <div class="dayrow">
          <span>{formatDay(w.day)}</span>
          <span><b>{(w.kg * 2.20462).toFixed(1)} lb</b> <span class="sub">({w.kg.toFixed(1)} kg)</span></span>
        </div>
      {/each}
    </div>

    </div>
  {/if}

  {#if view === 'history'}
    <div class="section-head"><div class="eyebrow">Sessions</div><h1>His<em>tory</em></h1><div class="sub">Edit or delete any logged session — totals and calendars update.</div></div>
    <div class="card history-card">
      <div class="tag">History</div>
      {#if showAddActivity}
        <AddActivity initialDay={selectedDate} onSave={addManualActivity} onCancel={() => (showAddActivity = false)} />
      {:else}
        <div class="row" style="margin-bottom:10px">
          <button class="btn2" onclick={() => (showAddActivity = true)}>+ Add activity</button>
          <span class="sub">Watch-tracked sessions (badminton, walks…) land here manually until auto-import.</span>
        </div>
      {/if}
      {#if sessions.length === 0}
        <div class="mascot-note mascot-note-large">
          <img class="mascot mascot-note-img" src={assetUrl('lin.webp')} width="480" height="480" loading="lazy" decoding="async" alt="Lin, the calm indigo chibi mascot, waiting for your first session" />
          <div>
            <div class="mascot-note-line">No sessions yet.</div>
            <div class="sub">First one tomorrow morning — Lin will be here.</div>
          </div>
        </div>
      {:else}
        {#each [...sessions].sort((a, b) => b.startTs - a.startTs).slice(0, 50) as s (s.id)}
          <div class="dayrow {sessionState(s.status).className}">
            <span><span aria-hidden="true">{sessionState(s.status).glyph}</span> {formatDay(s.day)}<br />{sessionLine(s)}</span>
            <span class="track-actions">
              <button class="btn2" onclick={() => startEdit(s)}>Edit</button>
              <button class="btn2 btn-danger" onclick={() => deleteSession(s.id)}>Delete</button>
            </span>
          </div>
        {/each}
      {/if}
    </div>
  {/if}

  {#if view === 'timer'}
    <div class="section-head">
      <div class="eyebrow">On/off timer</div>
      <h1>Interval <em>timer</em></h1>
      <div class="sub">Work and rest intervals over a looping chibi. Pick a format, press start — completion logs to your exercise history.</div>
    </div>
    <div class="card">
      <label class="field"><span>Exercise</span>
        <select bind:value={timerSlug} aria-label="Timer exercise">
          {#each BUILDER_CATALOG.filter((e) => e.daily108) as e (e.slug)}<option value={e.slug}>{e.name}</option>{/each}
        </select>
      </label>
      <div class="field"><span>Format</span>
        <div class="seg" role="group" aria-label="Interval format">
          {#each Object.entries(INTERVAL_PRESETS) as [id, p] (id)}
            <button class={timerPreset === id ? 'on' : ''} aria-pressed={timerPreset === id} onclick={() => applyTimerPreset(id)}>{p.label}</button>
          {/each}
          <button class={timerPreset === 'custom' ? 'on' : ''} aria-pressed={timerPreset === 'custom'} onclick={() => (timerPreset = 'custom')}>Custom</button>
        </div>
      </div>
      <div class="row" style="flex-wrap:wrap;gap:10px">
        <label class="field"><span>Work (sec)</span><input type="number" min="5" max="300" bind:value={timerWork} oninput={() => (timerPreset = 'custom')} /></label>
        <label class="field"><span>Rest (sec)</span><input type="number" min="0" max="300" bind:value={timerRest} oninput={() => (timerPreset = 'custom')} /></label>
        <label class="field"><span>Rounds</span><input type="number" min="1" max="99" bind:value={timerRounds} oninput={() => (timerPreset = 'custom')} /></label>
        <label class="field"><span>Prep (sec)</span><input type="number" min="0" max="30" bind:value={timerPrep} oninput={() => (timerPreset = 'custom')} /></label>
      </div>
    </div>
    {#key timerSlug}
      <IntervalTimer config={timerConfig} title={timerEntry?.name ?? ''} animSrc={timerTile?.animSrc ?? null} staticSrc={timerTile?.staticSrc ?? null} onComplete={logIntervalSession} />
    {/key}
  {/if}
  {#if view === 'builder'}
    <div class="section-head">
      <div class="eyebrow">Build your own</div>
      <h1>Custom <em>workout</em></h1>
      <div class="sub">Pick exercises, set sets × reps (flat, descending, or ascending) and any weight or band — then track it. Bodyweight first; add resistance where you have it.{profile?.equipment ? ` You noted: ${profile.equipment}.` : ''}</div>
    </div>
    <div class="card">
      <label class="field"><span>Workout name</span>
        <input type="text" placeholder="e.g. Morning strength" bind:value={builderName} />
      </label>
      <label class="field"><span>Search exercises</span>
        <input type="search" placeholder="Name or muscle…" bind:value={builderQuery} aria-label="Search exercises" />
      </label>
      <div class="seg" role="group" aria-label="Focus filter">
        {#each FOCUS_FILTERS as f (f.id)}
          <button class={builderFocus === f.id ? 'on' : ''} aria-pressed={builderFocus === f.id} onclick={() => (builderFocus = f.id)}>{f.label}</button>
        {/each}
      </div>
      <div class="builder-list">
        {#each builderCatalog as e (e.slug)}
          <div class="builder-row">
            <div>
              <div>{e.name}</div>
              <div class="sub">{focusTagsFor(e).join(' · ') || e.category} · {e.difficulty} · {e.muscles.join(', ')}</div>
            </div>
            {#if builderHas(e)}<span class="tag">Added</span>{:else}<button class="btn2" onclick={() => builderAdd(e)}>Add</button>{/if}
          </div>
        {/each}
      </div>
      {#if builderWorkout.length}
        <h3>Your workout ({builderWorkout.length})</h3>
        {#each builderWorkout as ex, i (ex.exerciseId + ':' + (ex.variant ?? ''))}
          <div class="builder-ex">
            <div class="builder-ex-head">
              <b>{builderNameFor(ex)}</b>
              <button class="btn2" onclick={() => (builderWorkout = moveInWorkout(builderWorkout, ex.exerciseId, -1, ex.variant))} disabled={i === 0}>↑</button>
              <button class="btn2" onclick={() => (builderWorkout = moveInWorkout(builderWorkout, ex.exerciseId, 1, ex.variant))} disabled={i === builderWorkout.length - 1}>↓</button>
              <button class="btn2" onclick={() => (builderWorkout = removeFromWorkout(builderWorkout, ex.exerciseId, ex.variant))}>Remove</button>
            </div>
            <div class="row">
              <label class="field"><span>Sets</span><input type="number" min="1" max="10" bind:value={ex.sets} /></label>
              <label class="field"><span>Reps</span><input type="number" min="1" max="100" bind:value={ex.reps} /></label>
              <div class="field"><span>Pattern</span>
                <div class="seg" role="group" aria-label="Rep pattern">
                  <button class={ex.pattern === 'flat' ? 'on' : ''} onclick={() => (ex.pattern = 'flat')}>Flat</button>
                  <button class={ex.pattern === 'descending' ? 'on' : ''} onclick={() => (ex.pattern = 'descending')}>Descending</button>
                  <button class={ex.pattern === 'ascending' ? 'on' : ''} onclick={() => (ex.pattern = 'ascending')}>Ascending</button>
                </div>
              </div>
              <label class="field"><span>Weight / resistance</span><input type="text" placeholder="e.g. 20 kg, band" bind:value={ex.weight} /></label>
              <div class="field"><span>Intervals</span>
                <div class="seg" role="group" aria-label="Interval format">
                  <button class={!ex.interval ? 'on' : ''} aria-pressed={!ex.interval} onclick={() => (ex.interval = undefined)}>Reps</button>
                  {#each Object.entries(INTERVAL_PRESETS) as [id, p] (id)}
                    <button class={ex.interval && ex.interval.workSec === p.config.workSec && ex.interval.restSec === p.config.restSec && ex.interval.rounds === p.config.rounds ? 'on' : ''} aria-pressed={!!ex.interval && ex.interval.workSec === p.config.workSec && ex.interval.restSec === p.config.restSec && ex.interval.rounds === p.config.rounds} onclick={() => (ex.interval = { workSec: p.config.workSec, restSec: p.config.restSec, rounds: p.config.rounds })}>{p.label}</button>
                  {/each}
                </div>
              </div>
            </div>
            <div class="sub">{expandSets(ex).join(' · ')} = {plannedTotal(ex)} reps</div>
          </div>
        {/each}
        <button class="btn btn-wide" onclick={saveBuilder}>Save workout</button>
      {/if}
    </div>
  {/if}
  {#if view === 'library'}
    <div class="section-head">
      <div class="eyebrow">Guidance · Lin &amp; Shao</div>
      <h1>Exercise <em>Library</em></h1>
      <div class="sub">{LIBRARY.length} moves — push, pull, kickboxing, yoga, tai chi, breathing. Hover to preview, tap for cues. Animations arrive in batches; a still Lin/Shao means that loop is “coming soon”.</div>
    </div>
    <div class="card">
      <input class="lib-search" type="search" placeholder="Search moves, muscles, equipment…" bind:value={libQuery} aria-label="Search library" />
      <div class="lib-chips" role="group" aria-label="Category">
        <button class="chip {libCat === 'all' ? 'on' : ''}" onclick={() => (libCat = 'all')}>All</button>
        {#each LIB_CATEGORIES as c (c.id)}
          <button class="chip {libCat === c.id ? 'on' : ''}" onclick={() => (libCat = c.id)}><img class="mascot chip-chibi" src={categoryTile(c.id).staticSrc} width="480" height="480" loading="lazy" decoding="async" alt="" aria-hidden="true" />{c.label}</button>
        {/each}
      </div>
      <div class="lib-filters">
        <label>Difficulty
          <select bind:value={libDiff}>
            <option value="all">All</option><option value="beginner">Beginner</option>
            <option value="intermediate">Intermediate</option><option value="advanced">Advanced</option>
          </select>
        </label>
        <label>Equipment
          <select bind:value={libEquip}>
            <option value="all">All</option>
            {#each libEquipment as eq (eq)}<option value={eq}>{eq}</option>{/each}
          </select>
        </label>
        <label>Type
          <select bind:value={libType}>
            <option value="all">All</option><option value="strength">Strength</option>
            <option value="mobility">Mobility</option><option value="balance">Balance</option>
            <option value="breathing">Breathing</option><option value="meditation">Meditation</option>
          </select>
        </label>
      </div>
      <div class="sub">{libFiltered.length} shown</div>
    </div>
    {#if libFiltered.length === 0}
      <div class="card"><div class="sub">No moves match — loosen a filter.</div></div>
    {/if}
    <div class="lib-grid">
      {#each libFiltered as e (e.slug)}
        <button
          class="abs-tile lib-tile"
          onclick={() => (libDetail = e)}
          onmouseenter={() => motionAllowed && (hoverLib = e.slug)}
          onmouseleave={() => hoverLib === e.slug && (hoverLib = null)}
          onfocus={() => motionAllowed && (hoverLib = e.slug)}
          onblur={() => hoverLib === e.slug && (hoverLib = null)}
        >
          <span class="abs-tile-media" style="--tile-tint:var(--{libraryTile(e).tint})" aria-hidden="true">
            {#if motionAllowed && hoverLib === e.slug && !failedAnims.includes(e.anim)}
              <img class="mascot abs-tile-img" src={e.anim} width="256" height="256" loading="lazy" decoding="async" alt="" onerror={() => markAnimFailed(e.anim)} />
            {:else}
              <img class="mascot tile-static-img" src={libraryTile(e).staticSrc} width="480" height="480" loading="lazy" decoding="async" alt="" />
            {/if}
          </span>
          <span class="abs-tile-name">{e.name}</span>
          <span class="abs-tile-note">{e.difficulty} · {e.equipment.join(' + ')}</span>
          <span class="abs-tile-note">{e.muscles.slice(0, 3).join(' · ')}</span>
        </button>
      {/each}
    </div>
  {/if}

  {#if libDetail}
    {const e = $derived(libDetail)}
    <div class="lib-overlay" role="presentation" onclick={() => (libDetail = null)}>
      <div class="card lib-detail" role="dialog" aria-modal="true" tabindex="-1" aria-label={e.name} onclick={(ev) => ev.stopPropagation()} onkeydown={(ev) => ev.key === 'Escape' && (libDetail = null)}>
        <div class="row">
          <div>
            <div class="tag">{LIB_CATEGORIES.find((c) => c.id === e.category)?.label} · {e.type}</div>
            <h3>{e.name}</h3>
          </div>
          <button class="btn2" onclick={() => (libDetail = null)} aria-label="Close"><CloseBold class="app-icon" width="18" height="18" aria-hidden="true" /></button>
        </div>
        <div class="lib-detail-media" aria-hidden="true">
          {#if motionAllowed && !failedAnims.includes(e.anim)}
            <img class="mascot lib-detail-img" src={e.anim} width="256" height="256" loading="lazy" decoding="async" alt="" onerror={() => markAnimFailed(e.anim)} />
          {:else}
            <img class="mascot lib-detail-static" src={libraryTile(e).staticSrc} width="480" height="480" loading="lazy" decoding="async" alt="" />
            <div class="sub">Animation coming soon — {libraryTile(e).who} is holding the pose; mirror the cues below.</div>
          {/if}
        </div>
        <div class="lib-tags">
          <span class="chip on">{e.difficulty}</span>
          {#each e.equipment as eq (eq)}<span class="chip">{eq}</span>{/each}
          {#each e.muscles as m (m)}<span class="chip">{m}</span>{/each}
        </div>
        {#if stagedForDetail}<StagedExerciseGuide stages={stagedForDetail.stages!} title={e.name} fallbackAnim={stagedForDetail.anim} referenceUrl={SURYA_REFERENCE_URL} />{/if}
        {#if e.caution}<p class="err"><DangerBold class="app-icon" width="1em" height="1em" aria-hidden="true" /> {e.caution}</p>{/if}
        <h4>Cues</h4>
        <ul class="lib-list">{#each e.cues as c (c)}<li>{c}</li>{/each}</ul>
        <h4>Common mistakes</h4>
        <ul class="lib-list">{#each e.mistakes as m (m)}<li>{m}</li>{/each}</ul>
        <p><b>Progression:</b> {e.progression}<br /><b>Regression:</b> {e.regression}</p>
        <a class="btn btn-wide" href={activityPath({ practiceId: e.slug, from: '/library' })}><TvBold class="app-icon" width="1em" height="1em" aria-hidden="true" /> Practice</a>
        <div class="sub" style="text-align:center;margin:6px 0 10px">Fullscreen animation + practice timer (count-up or countdown).</div>
        {#if e.daily108}
          <button class="btn2 btn-wide" onclick={() => useAsVariant(e)}>Use as Daily 108 variant</button>
          <div class="sub" style="text-align:center;margin-top:6px">Sets {DAILY_108.find((d) => d.id === e.daily108?.exerciseId)?.name} variant to “{e.daily108.variant}”.</div>
        {/if}
      </div>
    </div>
  {/if}

  {#if view === 'settings'}
    <div class="card">
      <div class="tag">Profile</div>
      <h3>About you</h3>
      <div class="sub">Gender picks your chibi (Lin / Shao) for measurements and guidance.</div>
      {#if profile}<ProfileAvatar {profile} editable onChange={onProfileSave} />{/if}
      <Onboarding initial={profile} onSave={onProfileSave} />
      {#if profile}
        <div style="margin-top:14px">
          <div class="tag">Units</div>
          <div class="sub">Global — Fit Test, tape measures and walk speed follow this. Stored values stay metric; only display changes.</div>
          <div class="seg" role="group" aria-label="Unit system" style="margin-top:8px">
            <button class={systemForUnits(profileUnits) === 'metric' ? 'on' : ''} onclick={() => void setProfileUnits(unitsForSystem('metric'))}>Metric · kg/cm/km</button>
            <button class={systemForUnits(profileUnits) === 'imperial' ? 'on' : ''} onclick={() => void setProfileUnits(unitsForSystem('imperial'))}>Imperial · lb/in/mi</button>
          </div>
          <div class="row" style="margin-top:10px;flex-wrap:wrap;align-items:center">
            <span class="sub">Weight</span>
            <div class="seg" role="group" aria-label="Weight unit">
              <button class={profileUnits.weight === 'kg' ? 'on' : ''} onclick={() => void setProfileUnits({ ...profileUnits, weight: 'kg' })}>kg</button>
              <button class={profileUnits.weight === 'lb' ? 'on' : ''} onclick={() => void setProfileUnits({ ...profileUnits, weight: 'lb' })}>lb</button>
            </div>
            <span class="sub">Tape</span>
            <div class="seg" role="group" aria-label="Tape unit">
              <button class={profileUnits.tape === 'cm' ? 'on' : ''} onclick={() => void setProfileUnits({ ...profileUnits, tape: 'cm' })}>cm</button>
              <button class={profileUnits.tape === 'in' ? 'on' : ''} onclick={() => void setProfileUnits({ ...profileUnits, tape: 'in' })}>in</button>
            </div>
            <span class="sub">Speed</span>
            <div class="seg" role="group" aria-label="Speed unit">
              <button class={profileUnits.distance === 'km' ? 'on' : ''} onclick={() => void setProfileUnits({ ...profileUnits, distance: 'km' })}>km/h</button>
              <button class={profileUnits.distance === 'mi' ? 'on' : ''} onclick={() => void setProfileUnits({ ...profileUnits, distance: 'mi' })}>mph</button>
            </div>
          </div>
        </div>
      {/if}
      <div class="row" style="margin-top:12px;flex-wrap:wrap">
        <button class="btn2" onclick={onLogout}>Log out</button>
        <span class="sub">Switching profiles lives on the sign-in screen after logout.</span>
      </div>
      <div class="row" style="margin-top:10px;flex-wrap:wrap">
        <button class="btn2 danger" onclick={() => (confirmDelete = true)}>Delete profile & data</button>
      </div>
      {#if confirmDelete}
        <div class="card" role="alertdialog" aria-label="Delete profile and data">
          <h3>Delete everything?</h3>
          <div class="sub">Erases your profile, tracking and synced data, and deletes your sign-in account. This cannot be undone.</div>
          <div class="row" style="margin-top:10px;flex-wrap:wrap">
            <button class="btn2" onclick={() => (confirmDelete = false)}>Cancel</button>
            <button class="btn2 danger" onclick={onDeleteAccount}>Delete everything</button>
          </div>
        </div>
      {/if}
    </div>
    <MediaScan catalog={scanCatalog} linked={mediaLinks} onSave={onScanSave} />
    <div class="card">
      <div class="tag">Your data</div>
      <h3>Local-first</h3>
      <div class="sub">
        Everything lives in this browser's IndexedDB under your local account. Export regularly —
        the JSON is also the future import format for katad/SQLite sync. Export includes My Chibi
        settings, snapshot metadata, programs, your active plan, Fit Test check-ins and diet
        settings/templates/logs, but never your selfie or meal photos — those blobs stay on this device.
      </div>
      <div class="sub" style="margin-top:8px">{syncStatus === 'synced' ? `Synced${lastSyncedAt ? ` · ${new Date(lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}` : syncStatus === 'syncing' ? 'Syncing…' : syncStatus === 'failed' ? 'Sync failed — retries on the next change or connection.' : syncPill.kind === 'local-only' ? 'Not signed in — changes stay on this device only until you sign in with a magic link.' : 'Signed in — changes push automatically.'}</div>
      <button class="btn btn-wide" style="margin-top:14px" onclick={exportData}>Export JSON</button>
      <button class="btn2 btn-wide" style="margin-top:8px" onclick={() => importInput?.click()}>Import JSON (replaces local data)</button>
      <input type="file" accept="application/json" bind:this={importInput} onchange={onImportFile} style="display:none" />
      <button class="btn2 btn-wide btn-danger" style="margin-top:8px" onclick={resetData}>Reset all data</button>
    </div>
    <div class="card">
      <div class="tag">About this slice</div>
      <div class="sub">
        Route A MVP: SvelteKit PWA, offline, no account, no cloud video. Sessions record day +
        start/stop + pauses so Apple Health data can be matched by timestamp later.
        {sessions.length} session(s), {weights.length} weight entr{weights.length === 1 ? 'y' : 'ies'} stored.
      </div>
      <div class="settings-mascots">
        <span class="settings-mascot">
          <img class="mascot mascot-tiny" src={assetUrl('lin.webp')} width="480" height="480" loading="lazy" decoding="async" alt="" aria-hidden="true" />
          <span>Lin</span>
        </span>
        <span class="sub">calm focus · peppy energy</span>
        <span class="settings-mascot">
          <img class="mascot mascot-tiny" src={assetUrl('shao.webp')} width="480" height="480" loading="lazy" decoding="async" alt="" aria-hidden="true" />
          <span>Shao</span>
        </span>
      </div>
    </div>
  {/if}
  {/if}
</div>

{#if profile && active && view !== 'session' && view !== 'correct' && view !== 'stopconfirm'}
  <button class="session-bar" onclick={() => go('session')} aria-label="Return to active session {active.title}">
    <span class="session-bar-dot" aria-hidden="true"></span>
    <span class="session-bar-text"><b>{active.title}</b> · {active.running ? 'tracking' : 'paused'} — tap to return</span>
    <span aria-hidden="true"><AltArrowRightBold class="app-icon" width="18" height="18" aria-hidden="true" /></span>
  </button>
{/if}
{#if profile && view !== 'session' && view !== 'correct' && view !== 'stopconfirm' && view !== 'edit'}
  <div class="sync-pill sync-pill-bar kind-{syncPill.kind}" role="status"><span class="sync-dot" aria-hidden="true"></span>{syncPill.label}</div>
{/if}
{#if profile && view !== 'session' && view !== 'correct' && view !== 'stopconfirm' && view !== 'edit'}
  <nav class="tabs" aria-label="Primary">
    <a class={(routeView === 'today' || routeView === 'week' || routeView === 'month') && !overlay ? 'on' : ''} href="/" aria-current={routeView === 'today' ? 'page' : undefined}>Today</a>
    <a class={routeView === 'active' || routeView === 'activeProgram' || overlay === 'setup' ? 'on' : ''} href="/active" aria-current={routeView === 'active' || routeView === 'activeProgram' ? 'page' : undefined}>Active</a>
    <a class={routeView === 'library' ? 'on' : ''} href="/library" aria-current={routeView === 'library' ? 'page' : undefined}>Library</a>
    <a class={routeView === 'diet' ? 'on' : ''} href="/diet" aria-current={routeView === 'diet' ? 'page' : undefined}>Diet</a>
    <a class={routeView === 'configure' ? 'on' : ''} href="/configure" aria-current={routeView === 'configure' ? 'page' : undefined}>Menu</a>
    {#if profile}
      <a class="tab-profile {routeView === 'settings' ? 'on' : ''}" href="/settings" aria-label="Profile — {profile.name} ({profile.email || 'local profile'})" title="{profile.name} · {profile.email || 'local profile'}"><span class="tab-avatar"><ProfileAvatar {profile} /></span>Profile</a>
    {/if}
  </nav>
{/if}
