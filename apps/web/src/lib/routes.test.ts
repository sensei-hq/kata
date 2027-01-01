import { describe, expect, it } from 'vitest';
import { ROUTE_PATHS, activityParamsFor, activityPath, activeProgramPath, programPath, routeInfoForPath, routeViewForPath } from './routes';
describe('routes', () => {
  it('maps every fixed path to its view', () => {
    for (const [view, path] of Object.entries(ROUTE_PATHS)) expect(routeViewForPath(path)).toBe(view);
  });
  it('maps program routes by slug or uuid', () => {
    expect(routeInfoForPath('/active/daily-108')).toEqual({ view: 'activeProgram', programParam: 'daily-108', redirectTo: null });
    expect(routeInfoForPath('/active/a17d4e90-5c62-4b3f-8d44-91e0c6f2b7a5').view).toBe('activeProgram');
    expect(routeInfoForPath('/programs/les-mills-combat-hybrid')).toEqual({ view: 'program', programParam: 'les-mills-combat-hybrid', redirectTo: null });
    expect(activeProgramPath('daily-108')).toBe('/active/daily-108');
    expect(programPath('daily-108')).toBe('/programs/daily-108');
  });
  it('legacy routes redirect to active program pages', () => {
    expect(routeInfoForPath('/calendar')).toEqual({ view: 'redirect', programParam: null, redirectTo: '/active/les-mills-combat-hybrid' });
    expect(routeInfoForPath('/daily-108/').redirectTo).toBe('/active/daily-108');
  });
  it('maps /activity to its view', () => {
    expect(routeViewForPath('/activity')).toBe('activity');
    expect(routeViewForPath('/activity/')).toBe('activity');
  });
  it('builds and parses activity params (exercise and track forms)', () => {
    const exPath = activityPath({ date: '2027-01-05', exerciseId: 'lunges', from: '/week' });
    expect(exPath).toBe('/activity?date=2027-01-05&exercise=lunges&from=%2Fweek');
    expect(activityParamsFor(exPath.split('?')[1] ?? '')).toEqual({
      date: '2027-01-05', exerciseId: 'lunges', trackId: null, practiceId: null, from: '/week'
    });
    const trackPath = activityPath({ date: '2027-01-05', trackId: '2027-01-05:0:hiit-power' });
    expect(activityParamsFor(trackPath.split('?')[1] ?? '')).toEqual({
      date: '2027-01-05', exerciseId: null, trackId: '2027-01-05:0:hiit-power', practiceId: null, from: null
    });
    expect(activityPath({})).toBe('/activity');
    expect(activityParamsFor('')).toEqual({ date: null, exerciseId: null, trackId: null, practiceId: null, from: null });
    const practicePath = activityPath({ practiceId: 'pull-dead-hang', from: '/library' });
    expect(activityParamsFor(practicePath.split('?')[1] ?? '')).toEqual({
      date: null, exerciseId: null, trackId: null, practiceId: 'pull-dead-hang', from: '/library'
    });
  });
  it('tolerates trailing slash; unknown paths are notfound', () => {
    expect(routeViewForPath('/library/')).toBe('library');
    expect(routeViewForPath('/active/')).toBe('active');
    expect(routeViewForPath('/nope')).toBe('notfound');
    expect(routeViewForPath('/active/a/b')).toBe('notfound');
  });
});
