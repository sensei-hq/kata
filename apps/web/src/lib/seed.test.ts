import { describe, expect, it } from 'vitest';
import { buildLesMillsSchedule, splitTracks, trackDisplayTitle, trackDurationLabel, trackDurationMinutes, youtubeTrackFor, VIDEO_FILES, DAILY_108, DAILY_TARGET_TOTAL } from './seed';

describe('Les Mills schedule', () => {
  const schedule = buildLesMillsSchedule();
  const byDate = new Map(schedule.map((d) => [d.date, d]));

  it('has filler Fri/Sat + rest Sun before Week 1', () => {
    expect(byDate.get('2027-01-01')?.tracks.map((t) => t.title)).toEqual(['COMBAT 30']);
    expect(byDate.get('2027-01-02')?.tracks.map((t) => t.title)).toEqual(['COMBAT 45']);
    expect(byDate.get('2027-01-03')?.isRest).toBe(true);
    expect(byDate.get('2027-01-01')?.isFiller).toBe(true);
  });

  it('starts Week 1 Day 1 on Monday 2027-01-04', () => {
    const d = byDate.get('2027-01-04');
    expect(d?.week).toBe(1);
    expect(d?.dayInWeek).toBe(1);
    expect(new Date(2027, 0, 4).getDay()).toBe(1); // Monday
  });

  it('rests every Sunday in weeks 1-8', () => {
    for (const d of schedule.filter((x) => x.week !== null && x.week <= 8)) {
      const [y, m, day] = d.date.split('-').map(Number);
      const dow = new Date(y, m - 1, day).getDay();
      if (dow === 0) expect(d.isRest, d.date).toBe(true);
      if (d.isRest) expect(dow, d.date).toBe(0);
    }
  });

  it('is 60 program days + 3 filler, week 9 is Mon-Thu ending 2027-03-04', () => {
    expect(schedule.filter((d) => !d.isFiller)).toHaveLength(60);
    expect(schedule).toHaveLength(63);
    const w9 = schedule.filter((d) => d.week === 9);
    expect(w9).toHaveLength(4);
    expect(w9[w9.length - 1].date).toBe('2027-03-04');
    expect(w9[w9.length - 1].label).toBe('HIIT: Plyo & Core Attack');
  });

  it('matches PDF spot checks in weeks 6-9', () => {
    expect(byDate.get('2027-02-11')?.label).toBe('Warrior 2: Lower Body & Inner Warrior'); // W6 Thu
    expect(byDate.get('2027-02-12')?.label).toBe('COMBAT 45 & Core Attack'); // W6 Fri
    expect(byDate.get('2027-02-19')?.label).toBe('COMBAT 60 LIVE'); // W7 Fri
    expect(byDate.get('2027-02-25')?.label).toBe('HIIT: Power & Inner Warrior'); // W8 Thu
  });

  it('splits & entries into separate tracks with video files', () => {
    expect(splitTracks('COMBAT 30 & Core Attack')).toEqual(['COMBAT 30', 'Core Attack']);
    expect(splitTracks('HIIT: Power & Inner Warrior')).toEqual(['HIIT: Power', 'Inner Warrior']);
    expect(splitTracks('Rest')).toEqual([]);
    const wed = byDate.get('2027-01-06');
    expect(wed?.tracks.map((t) => t.title)).toEqual(['COMBAT 30', 'Core Attack']);
    for (const d of schedule) {
      for (const t of d.tracks) {
        expect(VIDEO_FILES[t.title], t.title).toBeTruthy();
        expect(t.videoFile).toBe(VIDEO_FILES[t.title]);
      }
    }
  });
});

describe('Daily 108 seed', () => {
  it('has 6 exercises incl Abs, 648 total', () => {
    expect(DAILY_108).toHaveLength(6);
    expect(DAILY_TARGET_TOTAL).toBe(648);
    const abs = DAILY_108.find((e) => e.id === 'abs');
    expect(abs?.variants).toEqual(['Knee strikes (hiza-geri)', 'Side leg raises (yoko-geri prep)', 'V-ups', 'Flutter kicks', 'Horse stance (kiba-dachi)', 'Crunches', 'Hanging leg raises', 'Standing leg raises']);
  });
});

describe('trackDisplayTitle', () => {
  it('appends the filename descriptor to the track title', () => {
    expect(trackDisplayTitle({ id: 't1', title: 'COMBAT 30', videoFile: '03 Combat 30 - Kick Start.mp4' })).toBe('COMBAT 30 · Kick Start');
    expect(trackDisplayTitle({ id: 't2', title: 'HIIT: Power', videoFile: '07 HIIT 1 ~ Power.mp4' })).toBe('HIIT: Power');
    expect(trackDisplayTitle({ id: 't3', title: 'Core Attack', videoFile: '11 Core Attack.mp4' })).toBe('Core Attack');
    expect(trackDisplayTitle({ id: 't4', title: 'COMBAT 45', videoFile: '' })).toBe('COMBAT 45');
  });
});

describe('track duration', () => {
  it('reads minutes from the track title number', () => {
    expect(trackDurationMinutes({ id: 't1', title: 'COMBAT 30', videoFile: '' })).toBe(30);
    expect(trackDurationMinutes({ id: 't2', title: 'COMBAT 60 LIVE', videoFile: '' })).toBe(60);
    expect(trackDurationMinutes({ id: 't3', title: 'HIIT: Power', videoFile: '' })).toBeUndefined();
    expect(trackDurationLabel({ id: 't1', title: 'COMBAT 30', videoFile: '' })).toBe('30 minutes');
    expect(trackDurationLabel({ id: 't3', title: 'HIIT: Power', videoFile: '' })).toBeUndefined();
  });
});

describe('youtubeTrackFor', () => {
  it('builds a synthetic track keyed by slug with the program title', () => {
    expect(youtubeTrackFor('befit-30-day-six-pack-abs', 'BeFit: 30-Day Six Pack Abs')).toEqual({
      id: 'yt-befit-30-day-six-pack-abs',
      title: 'BeFit: 30-Day Six Pack Abs',
      videoFile: ''
    });
    expect(youtubeTrackFor('befit-30-day-six-pack-abs', 'BeFit: 30-Day Six Pack Abs', 'befit.mp4').videoFile).toBe('befit.mp4');
  });
});
