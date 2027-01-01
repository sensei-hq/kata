import { describe, expect, test } from 'vitest';
import { isMediaFile, matchMediaFiles, type ScanTarget } from './mediaScan';

const catalog: ScanTarget[] = [
  { key: 'COMBAT 30', title: 'COMBAT 30', videoFile: '03 Combat 30 - Kick Start.mp4' },
  { key: 'Core Attack', title: 'Core Attack', videoFile: '11 Core Attack.mp4' },
  { key: 'COMBAT 45', title: 'COMBAT 45', videoFile: '04 Combat 45 - Power Kata.mp4' }
];

describe('matchMediaFiles', () => {
  test('exact curated filename matches its catalog entry', () => {
    const r = matchMediaFiles(['03 Combat 30 - Kick Start.mp4'], catalog, 1000);
    expect(r.matched).toHaveLength(1);
    expect(r.matched[0].target.key).toBe('COMBAT 30');
    expect(r.matched[0].exact).toBe(true);
    expect(r.links[0]).toMatchObject({ id: 'COMBAT 30', catalogKey: 'COMBAT 30', fileName: '03 Combat 30 - Kick Start.mp4', exact: true, scannedAt: 1000 });
  });

  test('noisy renamed file fuzzy-matches via title + descriptor tokens', () => {
    const r = matchMediaFiles(['les mills combat 30 kick start.mp4', 'Core Attack rip.mp4'], catalog, 1000);
    expect(r.matched.map((m) => m.target.key).sort()).toEqual(['COMBAT 30', 'Core Attack']);
    expect(r.matched.every((m) => !m.exact)).toBe(true);
  });

  test('unrelated files stay unmatched and absent targets are reported missing', () => {
    const r = matchMediaFiles(['random.mp4', '03 Combat 30 - Kick Start.mp4'], catalog, 1000);
    expect(r.unmatchedFiles).toEqual(['random.mp4']);
    expect(r.missingTargets.map((t) => t.key)).toEqual(['Core Attack', 'COMBAT 45']);
  });

  test('exact match wins over a fuzzy contender for the same target', () => {
    const r = matchMediaFiles(['Core Attack rip.mp4', '11 Core Attack.mp4'], catalog, 1000);
    expect(r.matched).toHaveLength(1);
    expect(r.matched[0].fileName).toBe('11 Core Attack.mp4');
    expect(r.unmatchedFiles).toEqual(['Core Attack rip.mp4']);
  });
});

describe('isMediaFile', () => {
  test('accepts common video extensions case-insensitively', () => {
    expect(isMediaFile('a.MP4')).toBe(true);
    expect(isMediaFile('b.mkv')).toBe(true);
    expect(isMediaFile('c.webm')).toBe(true);
    expect(isMediaFile('notes.txt')).toBe(false);
    expect(isMediaFile('cover.pdf')).toBe(false);
  });
});
