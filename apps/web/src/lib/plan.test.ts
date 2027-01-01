import { describe, expect, it } from 'vitest';
import {
  activeBlockEntry,
  advanceBlock,
  entryStartedOn,
  FOUNDATION_START_DATE,
  blockEndDate,
  currentPrograms,
  normalizePlan,
  planEntry,
  projectedBlocks,
  setBlockDuration,
  setEntryRole,
  DAILY_108_PROGRAM_ID,
  LES_MILLS_PROGRAM_ID,
  combinedLoadSummary,
  defaultPlan,
  futurePrograms,
  includedPrograms,
  moveProgram,
  renamePlan,
  resolveProgram,
  seedPrograms,
  toggleProgram,
  planSuggestions,
  addSuggestedProgram,
  YOUTUBE_PROGRAM_LINKS,
  YOUTUBE_SESSION_MINUTES,
  youtubeMinutesFor,
  youtubeUrlFor
} from './plan';
import { buildCustomProgram } from './custom';

const programs = seedPrograms(1000);
const [lesMills, daily] = programs;

/** A fully adopted plan (the old seeded default), built explicitly. */
function fullPlan() {
  const fix = futurePrograms().find((p) => p.slug === '21-day-fix-extreme')!;
  const p90 = futurePrograms().find((p) => p.slug === 'p90x3-deluxe')!;
  return normalizePlan({
    ...defaultPlan(1000),
    entries: [
      { programId: DAILY_108_PROGRAM_ID, role: 'foundation', startDate: FOUNDATION_START_DATE },
      { programId: LES_MILLS_PROGRAM_ID, role: 'block', durationDays: 60, startDate: '2027-01-04', status: 'active' },
      { programId: fix.id, role: 'block', durationDays: 21, status: 'queued' },
      { programId: p90.id, role: 'block', durationDays: 90, status: 'queued' }
    ],
    programIds: []
  });
}

describe('plan seeds', () => {
  it('seeds both programs available with slug + uuid', () => {
    expect(programs.map((p) => p.slug)).toEqual(['les-mills-combat-hybrid', 'daily-108']);
    expect(lesMills.id).toBe(LES_MILLS_PROGRAM_ID);
    expect(daily.id).toBe(DAILY_108_PROGRAM_ID);
    expect(programs.every((p) => p.status === 'available')).toBe(true);
  });
  it('default plan is empty: first-timers start with no plan, suggestions adopt programs', () => {
    const plan = defaultPlan(1000);
    expect(plan.name).toBe('My Plan');
    expect(plan.entries).toEqual([]);
    expect(plan.programIds).toEqual([]);
  });
  it('future programs are coming-soon placeholders', () => {
    expect(futurePrograms().length).toBeGreaterThanOrEqual(4);
    expect(futurePrograms().every((p) => p.status === 'coming-soon')).toBe(true);
  });
});

describe('resolveProgram', () => {
  it('resolves slug and uuid, case-insensitively', () => {
    expect(resolveProgram(programs, 'daily-108')?.id).toBe(DAILY_108_PROGRAM_ID);
    expect(resolveProgram(programs, DAILY_108_PROGRAM_ID)?.slug).toBe('daily-108');
    expect(resolveProgram(programs, 'DAILY-108')?.slug).toBe('daily-108');
    expect(resolveProgram(programs, LES_MILLS_PROGRAM_ID.toUpperCase())?.slug).toBe(
      'les-mills-combat-hybrid'
    );
  });
  it('unknown param resolves to null', () => {
    expect(resolveProgram(programs, 'nope')).toBeNull();
    expect(resolveProgram(programs, '')).toBeNull();
    expect(resolveProgram(programs, null)).toBeNull();
  });
});

describe('toggleProgram', () => {
  it('removes active block (promotes next queued) and re-adds as queued block', () => {
    const plan = fullPlan();
    const without = toggleProgram(plan, lesMills, 2000);
    expect(without?.programIds).not.toContain(LES_MILLS_PROGRAM_ID);
    expect(without?.updatedAt).toBe(2000);
    expect(activeBlockEntry(without!)?.durationDays).toBe(21);
    const back = toggleProgram(without!, lesMills);
    expect(planEntry(back!, LES_MILLS_PROGRAM_ID)).toMatchObject({ role: 'block', status: 'queued', durationDays: 60 });
  });
  it('removing the last program leaves a valid empty plan', () => {
    const solo = normalizePlan({ ...defaultPlan(1000), entries: [{ programId: DAILY_108_PROGRAM_ID, role: 'foundation' }], programIds: [DAILY_108_PROGRAM_ID] });
    expect(toggleProgram(solo, daily)?.entries).toEqual([]);
    expect(toggleProgram(fullPlan(), daily)?.entries.some((e) => e.role === 'foundation')).toBe(false);
  });
  it('coming-soon programs can be queued as placeholder blocks', () => {
    const darebee = futurePrograms().find((p) => p.slug === 'darebee')!;
    const next = toggleProgram(fullPlan(), darebee);
    expect(planEntry(next!, darebee.id)).toMatchObject({ role: 'block', status: 'queued', durationDays: 30 });
  });
});

describe('moveProgram / renamePlan', () => {
  it('reorders and rejects out-of-range moves', () => {
    const plan = fullPlan();
    expect(moveProgram(plan, LES_MILLS_PROGRAM_ID, -1)?.programIds.slice(0, 2)).toEqual([
      LES_MILLS_PROGRAM_ID,
      DAILY_108_PROGRAM_ID
    ]);
    expect(moveProgram(plan, DAILY_108_PROGRAM_ID, -1)).toBeNull();
    expect(moveProgram(plan, 'unknown', 1)).toBeNull();
  });
  it('renames, ignoring blank names', () => {
    expect(renamePlan(defaultPlan(1000), '  Warrior Plan ').name).toBe('Warrior Plan');
    expect(renamePlan(defaultPlan(1000), '   ').name).toBe('My Plan');
  });
});

describe('combinedLoadSummary', () => {
  it('combines calendar track + daily reps', () => {
    const included = includedPrograms(fullPlan(), programs);
    expect(combinedLoadSummary(included, { calendarLabel: 'COMBAT 30', dailyTargetTotal: 648 })).toBe(
      'COMBAT 30 + 648 Daily 108 reps'
    );
    expect(combinedLoadSummary(included, { calendarIsRest: true })).toBe('Rest day + 648 Daily 108 reps');
  });
  it('single-program and empty plans', () => {
    expect(combinedLoadSummary([daily])).toBe('648 Daily 108 reps');
    expect(combinedLoadSummary([lesMills])).toBe('Les Mills Combat Hybrid track');
    expect(combinedLoadSummary([])).toBe('No programs in plan');
  });
});


describe('foundation + rotating blocks', () => {
  it('block end is inclusive: 60d from Jan 4 ends Mar 4', () => {
    expect(blockEndDate('2027-01-04', 60)).toBe('2027-03-04');
    expect(blockEndDate('2027-03-05', 21)).toBe('2027-03-25');
  });
  it('queued blocks chain projected dates from current block end', () => {
    const proj = projectedBlocks(fullPlan(), '2027-01-01');
    expect(proj.map((b) => [b.startDate, b.endDate, b.projected])).toEqual([
      ['2027-01-04', '2027-03-04', false],
      ['2027-03-05', '2027-03-25', true],
      ['2027-03-26', '2027-06-23', true]
    ]);
  });
  it('duration edits re-chain projections', () => {
    const plan = setBlockDuration(fullPlan(), LES_MILLS_PROGRAM_ID, 30)!;
    const proj = projectedBlocks(plan, '2027-01-01');
    expect(proj[0].endDate).toBe('2027-02-02');
    expect(proj[1].startDate).toBe('2027-02-03');
  });
  it('advance completes current, activates next, keeps history entry', () => {
    const next = advanceBlock(fullPlan(), '2027-03-05')!;
    expect(planEntry(next, LES_MILLS_PROGRAM_ID)?.status).toBe('completed');
    const active = activeBlockEntry(next)!;
    expect(active.durationDays).toBe(21);
    expect(active.startDate).toBe('2027-03-05');
    expect(next.entries).toHaveLength(4);
    // advancing early starts next block today, not in the future
    const early = advanceBlock(fullPlan(), '2027-02-01')!;
    expect(activeBlockEntry(early)?.startDate).toBe('2027-02-01');
  });
  it('today shows foundation + current block only', () => {
    const catalog = [...programs, ...futurePrograms()];
    expect(currentPrograms(fullPlan(), catalog).map((p) => p.slug)).toEqual(['daily-108', 'les-mills-combat-hybrid']);
    const advanced = advanceBlock(fullPlan(), '2027-03-05')!;
    expect(currentPrograms(advanced, catalog).map((p) => p.slug)).toEqual(['daily-108', '21-day-fix-extreme']);
  });
  it('role changes may leave zero foundations (empty/block-only plans are valid)', () => {
    expect(planEntry(setEntryRole(fullPlan(), DAILY_108_PROGRAM_ID, 'block')!, DAILY_108_PROGRAM_ID)?.role).toBe('block');
    const asFoundation = setEntryRole(fullPlan(), LES_MILLS_PROGRAM_ID, 'foundation')!;
    expect(planEntry(asFoundation, LES_MILLS_PROGRAM_ID)?.role).toBe('foundation');
    expect(activeBlockEntry(asFoundation)?.durationDays).toBe(21);
  });
  it('normalize migrates legacy programIds-only plans', () => {
    const legacy = { ...defaultPlan(1000), entries: undefined as never, programIds: [LES_MILLS_PROGRAM_ID, DAILY_108_PROGRAM_ID] };
    const plan = normalizePlan(legacy);
    expect(planEntry(plan, DAILY_108_PROGRAM_ID)?.role).toBe('foundation');
    expect(planEntry(plan, LES_MILLS_PROGRAM_ID)).toMatchObject({ role: 'block', status: 'active', durationDays: 60 });
  });
  it('normalize keeps an empty plan empty (no forced seed)', () => {
    const plan = normalizePlan({ ...defaultPlan(1000), name: 'Warrior', entries: [], programIds: [] });
    expect(plan.entries).toEqual([]);
    expect(plan.name).toBe('Warrior');
  });
  it('normalize does not force a foundation onto a block-only plan', () => {
    const plan = normalizePlan({ ...defaultPlan(1000), entries: [{ programId: LES_MILLS_PROGRAM_ID, role: 'block', durationDays: 60, status: 'active' }], programIds: [LES_MILLS_PROGRAM_ID] });
    expect(plan.entries).toHaveLength(1);
    expect(plan.entries[0].role).toBe('block');
  });
  it('entryStartedOn gates inclusion by start date', () => {
    expect(entryStartedOn(undefined, '2026-12-31')).toBe(true);
    expect(entryStartedOn('2027-01-01', '2026-12-31')).toBe(false);
    expect(entryStartedOn('2027-01-01', '2027-01-01')).toBe(true);
    expect(entryStartedOn('2027-01-01', '2027-01-02')).toBe(true);
  });
});

describe('first-run suggestions', () => {
  const trackTitles = { [LES_MILLS_PROGRAM_ID]: ['COMBAT 30', 'Core Attack', 'Combat 60'] };
  const catalogAll = [...programs, ...futurePrograms()];
  it('no baseline: Daily 108 stretch suggestion only, no video without folder matches', () => {
    const s = planSuggestions({ plan: defaultPlan(1000), programs, level: 'beginner', readiness: 'no-baseline', mediaTitles: new Set(), trackTitlesByProgram: trackTitles });
    expect(s.map((x) => x.program.slug)).toEqual(['daily-108']);
    expect(s[0].tag).toBe('Stretch goal');
    expect(s[0].rationale).toContain('baseline');
  });
  it('ready baseline calibrates the Daily 108 rationale', () => {
    const s = planSuggestions({ plan: defaultPlan(1000), programs, level: 'intermediate', readiness: 'ready', mediaTitles: new Set(), trackTitlesByProgram: trackTitles });
    expect(s[0].rationale).toContain('within reach');
  });
  it('building baseline frames 108 as the stretch, not day one', () => {
    const s = planSuggestions({ plan: defaultPlan(1000), programs, level: 'beginner', readiness: 'building', mediaTitles: new Set(), trackTitlesByProgram: trackTitles });
    expect(s[0].rationale).toContain('Build up');
  });
  it('folder matches suggest the mapped video program with counts', () => {
    const s = planSuggestions({ plan: defaultPlan(1000), programs, level: 'beginner', readiness: 'ready', mediaTitles: new Set(['COMBAT 30', 'Core Attack']), trackTitlesByProgram: trackTitles });
    const lm = s.find((x) => x.program.id === LES_MILLS_PROGRAM_ID)!;
    expect(lm).toBeTruthy();
    expect(lm.matchedTracks).toBe(2);
    expect(lm.totalTracks).toBe(3);
    expect(lm.rationale).toContain('2 of 3');
  });
  it('already-included programs are not suggested', () => {
    const s = planSuggestions({ plan: fullPlan(), programs, level: 'expert', readiness: 'ready', mediaTitles: new Set(['COMBAT 30']), trackTitlesByProgram: trackTitles });
    expect(s).toEqual([]);
  });
  it('addSuggestedProgram stamps foundation startDate today', () => {
    const next = addSuggestedProgram(defaultPlan(1000), daily, '2027-02-10');
    expect(planEntry(next, DAILY_108_PROGRAM_ID)).toMatchObject({ role: 'foundation', startDate: '2027-02-10' });
  });
  it('custom programs join as always-on foundation, never queued behind a block', () => {
    const custom = buildCustomProgram('Mine', [{ exerciseId: 'push-ups', variant: 'Diamond', sets: 3, reps: 12, pattern: 'flat' }], 'u-test', 1000);
    const next = addSuggestedProgram(fullPlan(), custom, '2027-02-10');
    expect(planEntry(next, custom.id)).toMatchObject({ role: 'foundation', startDate: '2027-02-10' });
    expect(activeBlockEntry(next)?.programId).toBe(LES_MILLS_PROGRAM_ID);
  });
  it('addSuggestedProgram stamps an active block today; a queued block stays unstamped', () => {
    const first = addSuggestedProgram(defaultPlan(1000), lesMills, '2027-02-10');
    expect(planEntry(first, LES_MILLS_PROGRAM_ID)).toMatchObject({ role: 'block', status: 'active', startDate: '2027-02-10' });
    const fix = futurePrograms().find((p) => p.slug === '21-day-fix-extreme')!;
    const second = addSuggestedProgram(first, fix, '2027-02-10');
    expect(planEntry(second, fix.id)).toMatchObject({ role: 'block', status: 'queued' });
    expect(planEntry(second, fix.id)?.startDate).toBeUndefined();
  });
  it('tier-matched catalog programs are suggested for the baseline level', () => {
    const s = planSuggestions({ plan: defaultPlan(1000), programs: catalogAll, level: 'beginner', readiness: 'no-baseline', mediaTitles: new Set(), trackTitlesByProgram: trackTitles });
    const slugs = s.map((x) => x.program.slug);
    expect(slugs).toContain('darebee');
    expect(slugs).toContain('yoga-flow');
    expect(slugs).not.toContain('21-day-fix-extreme');
    expect(slugs).not.toContain('p90x3-deluxe');
    expect(s.find((x) => x.program.slug === 'darebee')?.tag).toBe('For your level');
  });
  it('intermediate baseline suggests the BeFit YouTube program', () => {
    const s = planSuggestions({ plan: defaultPlan(1000), programs: catalogAll, level: 'intermediate', readiness: 'ready', mediaTitles: new Set(), trackTitlesByProgram: trackTitles });
    const befit = s.find((x) => x.program.slug === 'befit-30-day-six-pack-abs');
    expect(befit).toBeTruthy();
    expect(befit!.rationale).toContain('intermediate');
    expect(befit!.rationale).toContain('YouTube');
  });
  it('folder match overrides tier (videos already on disk win)', () => {
    const s = planSuggestions({ plan: defaultPlan(1000), programs: catalogAll, level: 'beginner', readiness: 'building', mediaTitles: new Set(['COMBAT 30']), trackTitlesByProgram: trackTitles });
    expect(s.find((x) => x.program.id === LES_MILLS_PROGRAM_ID)?.tag).toBe('Folder match');
  });
  it('youtube catalog entries carry difficulty + youtube.com links only', () => {
    const yt = futurePrograms().filter((p) => p.slug.startsWith('befit-') || p.slug.startsWith('yoga-with-adriene') || p.slug.startsWith('30-day-calisthenics'));
    expect(yt.map((p) => p.slug)).toEqual(['befit-30-day-six-pack-abs', 'yoga-with-adriene-30-days', '30-day-calisthenics']);
    for (const p of yt) {
      expect(p.difficulty).toBeTruthy();
      expect(YOUTUBE_PROGRAM_LINKS[p.slug]).toMatch(/^https:\/\/www\.youtube\.com\//);
    }
    expect(futurePrograms().every((p) => p.difficulty)).toBe(true);
  });
  it('every youtube program has a typical session length for the timer', () => {
    for (const slug of Object.keys(YOUTUBE_PROGRAM_LINKS)) {
      expect(YOUTUBE_SESSION_MINUTES[slug], slug).toBeGreaterThanOrEqual(5);
      expect(YOUTUBE_SESSION_MINUTES[slug], slug).toBeLessThanOrEqual(60);
    }
  });
  it('user playlist metadata wins over the seeded maps', () => {
    const p = { ...daily, slug: 'befit-30-day-six-pack-abs', youtube: { playlistId: 'PLx12345678', url: 'https://www.youtube.com/playlist?list=PLx12345678', visibility: 'private' as const, ownership: 'mine' as const, sessionMinutes: 45 } };
    expect(youtubeUrlFor(p)).toBe('https://www.youtube.com/playlist?list=PLx12345678');
    expect(youtubeMinutesFor(p)).toBe(45);
    expect(youtubeMinutesFor(daily)).toBe(20);
  });
  it('befit sessions are marked 30 minutes in the catalog', () => {
    expect(YOUTUBE_SESSION_MINUTES['befit-30-day-six-pack-abs']).toBe(30);
  });
  it('sedentary flexibility goal surfaces yoga/tai-chi above tier', () => {
    const s = planSuggestions({ plan: defaultPlan(1000), programs: catalogAll, level: 'intermediate', readiness: 'ready', prefs: { goal: 'flexibility', activity: 'sedentary' }, mediaTitles: new Set(), trackTitlesByProgram: trackTitles });
    const yoga = s.find((x) => x.program.slug === 'yoga-flow');
    expect(yoga?.tag).toBe('For your goal');
    expect(yoga?.rationale).toContain('flexibility');
    const tai = s.find((x) => x.program.slug === 'tai-chi-qigong');
    expect(tai?.tag).toBe('For your goal');
  });
  it('lose-fat goal at beginner suggests BeFit but never advanced P90X3', () => {
    const s = planSuggestions({ plan: defaultPlan(1000), programs: catalogAll, level: 'beginner', readiness: 'building', prefs: { goal: 'lose-fat', activity: 'light' }, mediaTitles: new Set(), trackTitlesByProgram: trackTitles });
    const befit = s.find((x) => x.program.slug === 'befit-30-day-six-pack-abs');
    expect(befit?.tag).toBe('For your goal');
    expect(befit?.rationale).toContain('lose fat');
    expect(s.map((x) => x.program.slug)).not.toContain('p90x3-deluxe');
  });
});
