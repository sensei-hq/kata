import { describe, expect, it } from 'vitest';
import {
  buildYoutubeProgram, calendarFromInfo, enrichYoutubeInput, inferYoutubeMeta, medianDurationSec,
  parseIso8601Duration, parseYoutubePlaylistUrl, validateYoutubePlaylistInput, watchUrlForItem,
  type YoutubePlaylistInfo, type YoutubePlaylistInput
} from './ytPlaylist';

describe('parseYoutubePlaylistUrl', () => {
  it('parses playlist, watch+list, mobile and youtu.be links', () => {
    expect(parseYoutubePlaylistUrl('https://www.youtube.com/playlist?list=PLabc123456789')).toEqual({
      playlistId: 'PLabc123456789', url: 'https://www.youtube.com/playlist?list=PLabc123456789'
    });
    expect(parseYoutubePlaylistUrl('https://youtube.com/watch?v=dQw4w9WgXcQ&list=UUxyz987654321')?.playlistId).toBe('UUxyz987654321');
    expect(parseYoutubePlaylistUrl('https://m.youtube.com/playlist?list=PLabc123456789')?.url).toContain('list=PLabc123456789');
    expect(parseYoutubePlaylistUrl('https://youtu.be/dQw4w9WgXcQ?list=PLabc123456789')?.videoId).toBe('dQw4w9WgXcQ');
  });
  it('rejects non-youtube and list-less links', () => {
    expect(parseYoutubePlaylistUrl('https://vimeo.com/12345')).toBeNull();
    expect(parseYoutubePlaylistUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBeNull();
    expect(parseYoutubePlaylistUrl('not a url')).toBeNull();
  });
});

describe('inferYoutubeMeta', () => {
  it('beginner mobility title gets beginner + explicit minutes', () => {
    const m = inferYoutubeMeta('Gentle Morning Mobility — 30 minute flow');
    expect(m.difficulty).toBe('beginner');
    expect(m.sessionMinutes).toBe(30);
  });
  it('advanced hardcore title gets advanced', () => {
    expect(inferYoutubeMeta('Hardcore Strength — Advanced').difficulty).toBe('advanced');
  });
  it('extracts program days from the title', () => {
    expect(inferYoutubeMeta('30 Day Abs Challenge').programDays).toBe(30);
    expect(inferYoutubeMeta('Morning Mobility').programDays).toBe(30);
  });
});

const valid: YoutubePlaylistInput = {
  title: 'Morning Mobility 30 minute',
  url: 'https://www.youtube.com/playlist?list=PLtest1234567890',
  creator: 'Some Channel',
  difficulty: 'beginner',
  sessionMinutes: 30,
  ownership: 'theirs',
  visibility: 'private',
  confirmPublic: false
};

describe('validate + build', () => {
  it('private playlist needs no public confirmation', () => {
    expect(validateYoutubePlaylistInput(valid)).toEqual([]);
  });
  it('sharing to the public catalog requires confirming it is public', () => {
    const errors = validateYoutubePlaylistInput({ ...valid, visibility: 'public-catalog' });
    expect(errors.join(' ')).toContain('public');
    expect(validateYoutubePlaylistInput({ ...valid, visibility: 'public-catalog', confirmPublic: true })).toEqual([]);
  });
  it('missing title or bad link errors', () => {
    expect(validateYoutubePlaylistInput({ ...valid, title: ' ' }).length).toBeGreaterThan(0);
    expect(validateYoutubePlaylistInput({ ...valid, url: 'https://example.com/list=PLx' }).length).toBeGreaterThan(0);
  });
  it('builds a calendar program with youtube metadata', () => {
    const p = buildYoutubeProgram(valid, 'u-test', 5000);
    expect(p.kind).toBe('calendar');
    expect(p.slug).toMatch(/^yt-morning-mobility-30-minute/);
    expect(p.userId).toBe('u-test');
    expect(p.youtube).toMatchObject({
      playlistId: 'PLtest1234567890',
      visibility: 'private',
      ownership: 'theirs',
      sessionMinutes: 30,
      creator: 'Some Channel'
    });
    expect(p.description).toContain('Some Channel');
  });
});

describe('playlist enrichment', () => {
  const info: YoutubePlaylistInfo = {
    title: '30 Day Mobility Challenge',
    channelTitle: 'Mobility Channel',
    items: [
      { videoId: 'v1111111111', title: 'Day 1 Flow', durationSec: 600 },
      { videoId: 'v2222222222', title: 'Day 2 Flow', durationSec: 900 },
      { videoId: 'v3333333333', title: 'Day 3 Flow', durationSec: 1800 }
    ]
  };
  it('median duration ignores missing values', () => {
    expect(medianDurationSec(info.items)).toBe(900);
    expect(medianDurationSec([{ videoId: 'x', title: 'x' }])).toBeUndefined();
  });
  it('enrich fills only empty gaps and sets minutes from the median', () => {
    const base: YoutubePlaylistInput = { title: '', url: 'https://www.youtube.com/playlist?list=PLtest1234567890', creator: '', difficulty: 'beginner', sessionMinutes: 20, ownership: 'theirs', visibility: 'private', confirmPublic: false };
    const en = enrichYoutubeInput(base, info);
    expect(en).toMatchObject({ title: '30 Day Mobility Challenge', creator: 'Mobility Channel', sessionMinutes: 15 });
    const kept = enrichYoutubeInput({ ...base, title: 'Mine', creator: 'Me', sessionMinutes: 45 }, info);
    expect(kept.title).toBe('Mine');
    expect(kept.creator).toBe('Me');
    expect(kept.sessionMinutes).toBe(45);
  });
  it('calendar caps at 100 items and drops id-less entries', () => {
    const many = calendarFromInfo({ items: [...Array.from({ length: 150 }, (_, i) => ({ videoId: `v${i}`, title: `T${i}` })), { videoId: '', title: 'No id' }] });
    expect(many).toHaveLength(100);
    expect(watchUrlForItem('PLtest1234567890', many[1], 1)).toBe('https://www.youtube.com/watch?v=v1&list=PLtest1234567890&index=2');
  });
  it('parses ISO8601 durations', () => {
    expect(parseIso8601Duration('PT10M')).toBe(600);
    expect(parseIso8601Duration('PT1H2M3S')).toBe(3723);
    expect(parseIso8601Duration('PT45S')).toBe(45);
    expect(parseIso8601Duration('junk')).toBeUndefined();
  });
  it('built program stores calendar items and days = item count', () => {
    const input: YoutubePlaylistInput = { title: '30 Day Mobility Challenge', url: 'https://www.youtube.com/playlist?list=PLtest1234567890', creator: 'Mobility Channel', difficulty: 'beginner', sessionMinutes: 15, ownership: 'theirs', visibility: 'private', confirmPublic: false };
    const p = buildYoutubeProgram(input, 'u-test', 5000, calendarFromInfo(info));
    expect(p.defaultDurationDays).toBe(3);
    expect(p.youtube?.items).toHaveLength(3);
    expect(p.youtube?.items?.[0]).toMatchObject({ videoId: 'v1111111111', title: 'Day 1 Flow', durationSec: 600 });
  });
});
