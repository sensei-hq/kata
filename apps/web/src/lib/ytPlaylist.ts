/** Add-a-YouTube-playlist: link parsing, gap inference from the title
 * (metadata YouTube won't hand us without scraping), sharing consent
 * validation, and user program creation. Playlists are private by
 * default; sharing to the public catalog requires confirming the
 * playlist is public. */
import type { Difficulty, Program, YoutubePlaylistMeta } from './plan';
import { newId } from './types';

export type YoutubeOwnership = YoutubePlaylistMeta['ownership'];
export type YoutubeVisibility = YoutubePlaylistMeta['visibility'];

export interface ParsedYoutubePlaylist {
  playlistId: string;
  videoId?: string;
  url: string;
}

const HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtu.be']);

export function parseYoutubePlaylistUrl(input: string): ParsedYoutubePlaylist | null {
  let u: URL;
  try {
    u = new URL(input.trim());
  } catch {
    return null;
  }
  if (!HOSTS.has(u.hostname.toLowerCase())) return null;
  const list = u.searchParams.get('list') ?? '';
  if (!/^[A-Za-z0-9_-]{8,}$/.test(list)) return null;
  const videoId = u.searchParams.get('v') ?? (u.hostname.toLowerCase() === 'youtu.be' ? u.pathname.slice(1) || undefined : undefined);
  return {
    playlistId: list,
    videoId: videoId || undefined,
    url: `https://www.youtube.com/playlist?list=${list}`
  };
}

export interface InferredYoutubeMeta {
  difficulty: Difficulty;
  sessionMinutes: number;
  programDays: number;
}

export function inferYoutubeMeta(title: string): InferredYoutubeMeta {
  const t = title.toLowerCase();
  const difficulty: Difficulty = /\b(advanced|extreme|hardcore|insane|beast mode)\b/.test(t)
    ? 'advanced'
    : /\b(beginner|easy|gentle|starter|mobility|stretch|yoga|tai chi|qigong|breathing)\b/.test(t)
      ? 'beginner'
      : 'intermediate';
  const minMatch = t.match(/(\d{1,3})\s*-?\s*(?:min|minute)/);
  const sessionMinutes = minMatch
    ? Math.min(120, Math.max(5, Number(minMatch[1])))
    : difficulty === 'beginner'
      ? 10
      : difficulty === 'advanced'
        ? 30
        : 20;
  const dayMatch = t.match(/(\d{1,3})\s*-?\s*days?\b/);
  const programDays = dayMatch ? Math.min(365, Math.max(1, Number(dayMatch[1]))) : 30;
  return { difficulty, sessionMinutes, programDays };
}

export interface YoutubePlaylistInput {
  title: string;
  url: string;
  creator?: string;
  difficulty: Difficulty;
  sessionMinutes: number;
  ownership: YoutubeOwnership;
  visibility: YoutubeVisibility;
  confirmPublic: boolean;
  programDays?: number;
}

export function validateYoutubePlaylistInput(i: YoutubePlaylistInput): string[] {
  const errors: string[] = [];
  if (!i.title.trim()) errors.push('Give the playlist a title');
  if (!parseYoutubePlaylistUrl(i.url)) errors.push('Paste a valid YouTube playlist link');
  if (!Number.isFinite(i.sessionMinutes) || i.sessionMinutes < 5 || i.sessionMinutes > 120) {
    errors.push('Session minutes: enter 5–120');
  }
  if (i.visibility === 'public-catalog' && !i.confirmPublic) {
    errors.push('Confirm this is a public playlist before sharing it to the catalog — private playlists stay private');
  }
  return errors;
}

export interface YtCalendarItem {
  videoId: string;
  title: string;
  durationSec?: number;
}

export interface YoutubePlaylistInfo {
  title?: string;
  channelTitle?: string;
  items: YtCalendarItem[];
}

/** ISO-8601 duration ('PT1H2M3S') -> seconds, or undefined. */
export function parseIso8601Duration(s: string): number | undefined {
  const m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(s.trim());
  if (!m || (m[1] == null && m[2] == null && m[3] == null)) return undefined;
  return Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
}

export function medianDurationSec(items: YtCalendarItem[]): number | undefined {
  const ds = items.map((i) => i.durationSec).filter((d): d is number => typeof d === 'number' && d > 0).sort((a, b) => a - b);
  if (!ds.length) return undefined;
  return ds[Math.floor(ds.length / 2)];
}

/** Playlist videos as calendar items: valid entries only, capped at 100. */
export function calendarFromInfo(info: YoutubePlaylistInfo): YtCalendarItem[] {
  return info.items
    .filter((i) => i.videoId.trim() && i.title.trim())
    .slice(0, 100)
    .map((i) => ({ videoId: i.videoId, title: i.title.trim(), durationSec: i.durationSec }));
}

export function watchUrlForItem(playlistId: string, item: YtCalendarItem, index: number): string {
  return `https://www.youtube.com/watch?v=${item.videoId}&list=${playlistId}&index=${index + 1}`;
}

/** Fill form gaps from fetched playlist info. User-entered title/creator
 * always win; session minutes come from the median video duration
 * unless the user already changed them from the 20-minute default. */
export function enrichYoutubeInput(input: YoutubePlaylistInput, info: YoutubePlaylistInfo): YoutubePlaylistInput {
  const med = medianDurationSec(info.items);
  const sessionMinutes =
    med != null && (!input.sessionMinutes || input.sessionMinutes === 20)
      ? Math.min(120, Math.max(5, Math.round(med / 60)))
      : input.sessionMinutes;
  return {
    ...input,
    title: input.title.trim() ? input.title : (info.title ?? ''),
    creator: input.creator?.trim() ? input.creator : (info.channelTitle ?? ''),
    sessionMinutes
  };
}

export function buildYoutubeProgram(i: YoutubePlaylistInput, userId: string, now = Date.now(), items?: YtCalendarItem[]): Program {
  const parsed = parseYoutubePlaylistUrl(i.url)!;
  const inferred = inferYoutubeMeta(i.title);
  const base = i.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'playlist';
  const creator = i.creator?.trim() || undefined;
  return {
    id: newId(),
    slug: `yt-${base}-${parsed.playlistId.slice(0, 6).toLowerCase()}`,
    name: i.title.trim(),
    kind: 'calendar',
    description: creator
      ? `YouTube playlist by ${creator} — plays on YouTube unless a linked local download is found.`
      : 'YouTube playlist — plays on YouTube unless a linked local download is found.',
    coverEmoji: '🎬',
    gradient: 'linear-gradient(150deg, rgb(var(--c-warm-2)), rgb(var(--c-calm)) 85%)',
    status: 'available',
    defaultDurationDays: items?.length ? items.length : (i.programDays ?? inferred.programDays),
    difficulty: i.difficulty,
    youtube: {
      playlistId: parsed.playlistId,
      url: parsed.url,
      visibility: i.visibility,
      ownership: i.ownership,
      sessionMinutes: Math.min(120, Math.max(5, Math.round(i.sessionMinutes) || 20)),
      creator,
      // Clone: callers pass $state proxies, which IDB cannot clone.
      items: items?.length ? items.map((i) => ({ ...i })) : undefined
    },
    userId,
    createdAt: now,
    updatedAt: now
  };
}
