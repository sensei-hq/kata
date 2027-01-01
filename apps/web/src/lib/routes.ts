/** Route mapping. One active plan composed of programs:
 *   /                     Today (combined foundation + block checklist)
 *   /week                 This Week (Mon–Sun plan cards + day detail)
 *   /month                This Month (foundation ring + block glyph grid)
 *   /active               active plan overview
 *   /active/[program]     program in the plan (slug or UUID)
 *   /programs             catalog + plan builder (mix & match)
 *   /programs/[program]   program detail / preview (slug or UUID)
 *   /library /progress /fit-test /diet /history /settings
 * Legacy /calendar and /daily-108 redirect to their /active/[program].
 */
export type RouteView =
  | 'today'
  | 'week'
  | 'month'
  | 'activity'
  | 'configure'
  | 'active'
  | 'activeProgram'
  | 'programs'
  | 'program'
  | 'library'
  | 'builder'
  | 'timer'
  | 'progress'
  | 'fitTest'
  | 'diet'
  | 'history'
  | 'settings'
  | 'redirect'
  | 'notfound';

export interface RouteInfo {
  view: RouteView;
  /** Raw [program] param (slug or UUID) for program routes. */
  programParam: string | null;
  /** Redirect target for legacy routes. */
  redirectTo: string | null;
}

export const ROUTE_PATHS = {
  today: '/',
  week: '/week',
  month: '/month',
  activity: '/activity',
  configure: '/configure',
  active: '/active',
  programs: '/programs',
  library: '/library',
  builder: '/builder',
  timer: '/timer',
  progress: '/progress',
  fitTest: '/fit-test',
  diet: '/diet',
  history: '/history',
  settings: '/settings'
} as const;

export const LEGACY_REDIRECTS: Record<string, string> = {
  '/calendar': '/active/les-mills-combat-hybrid',
  '/daily-108': '/active/daily-108'
};

export function activeProgramPath(slug: string): string {
  return `/active/${slug}`;
}
export function programPath(slug: string): string {
  return `/programs/${slug}`;
}

/** Activity screen params: one day slot (exercise or video track),
 * deep-linkable from Today/Week/Month/day-detail. `from` is the
 * source path Back returns to. Pure parse/build like the rest of
 * this module; App owns applying them to its state. */
export interface ActivityParams {
  date: string | null;
  exerciseId: string | null;
  trackId: string | null;
  /** Library entry slug for a no-log practice run on this screen. */
  practiceId: string | null;
  from: string | null;
}

export function activityPath(p: Partial<ActivityParams>): string {
  const qs = new URLSearchParams();
  if (p.date) qs.set('date', p.date);
  if (p.exerciseId) qs.set('exercise', p.exerciseId);
  if (p.trackId) qs.set('track', p.trackId);
  if (p.practiceId) qs.set('practice', p.practiceId);
  if (p.from) qs.set('from', p.from);
  const s = qs.toString();
  return s ? `/activity?${s}` : '/activity';
}

export interface TimerParams {
  exerciseSlug: string | null;
  workSec: number | null;
  restSec: number | null;
  rounds: number | null;
  prepSec: number | null;
}

function optInt(params: URLSearchParams, key: string): number | null {
  const raw = params.get(key);
  if (raw == null || raw.trim() === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) ? Math.round(n) : null;
}

export function timerParamsFor(search: string): TimerParams {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  return {
    exerciseSlug: params.get('ex'),
    workSec: optInt(params, 'work'),
    restSec: optInt(params, 'rest'),
    rounds: optInt(params, 'rounds'),
    prepSec: optInt(params, 'prep')
  };
}

export function activityParamsFor(search: string): ActivityParams {
  const qs = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  return {
    date: qs.get('date'),
    exerciseId: qs.get('exercise'),
    trackId: qs.get('track'),
    practiceId: qs.get('practice'),
    from: qs.get('from')
  };
}

export const ROUTE_TITLES: Record<RouteView, string> = {
  today: 'Today · kata',
  week: 'This week · kata',
  month: 'This month · kata',
  activity: 'Activity · kata',
  configure: 'Configure · kata',
  active: 'Active plan · kata',
  activeProgram: 'Active plan · kata',
  programs: 'Programs · kata',
  program: 'Program · kata',
  library: 'Library · kata',
  builder: 'Build your plan · kata',
  timer: 'Interval timer · kata',
  progress: 'Progress · kata',
  fitTest: 'Fit Test · kata',
  diet: 'Diet · kata',
  history: 'History · kata',
  settings: 'Settings · kata',
  redirect: 'kata',
  notfound: 'Not found · kata'
};

export function routeInfoForPath(pathname: string): RouteInfo {
  const clean = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  const redirectTo = LEGACY_REDIRECTS[clean];
  if (redirectTo) return { view: 'redirect', programParam: null, redirectTo };

  const fixed = (Object.entries(ROUTE_PATHS) as [RouteView, string][]).find(([, p]) => p === clean);
  if (fixed) return { view: fixed[0], programParam: null, redirectTo: null };

  const activeMatch = clean.match(/^\/active\/([^/]+)$/);
  if (activeMatch) return { view: 'activeProgram', programParam: activeMatch[1], redirectTo: null };
  const programMatch = clean.match(/^\/programs\/([^/]+)$/);
  if (programMatch) return { view: 'program', programParam: programMatch[1], redirectTo: null };

  return { view: 'notfound', programParam: null, redirectTo: null };
}

export function routeViewForPath(pathname: string): RouteView {
  return routeInfoForPath(pathname).view;
}
