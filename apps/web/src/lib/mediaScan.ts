/** Folder-scan matching: picked media filenames -> curated catalog
 * entries. Pure and unit-tested; the picker/walk lives in the
 * MediaScan component. Links recorded here are private device-local
 * metadata (never exported): they override the curated filename when
 * the user renamed their rips. */

export const MEDIA_EXTENSIONS = ['.mp4', '.mkv', '.webm', '.mov', '.m4v'] as const;

export function isMediaFile(name: string): boolean {
  const lower = name.toLowerCase();
  return MEDIA_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

export interface ScanTarget {
  /** Stable catalog key (track title). One link per key. */
  key: string;
  title: string;
  /** Curated filename from the catalog (may be ''). */
  videoFile: string;
}

export interface MediaLink {
  id: string;
  catalogKey: string;
  title: string;
  fileName: string;
  exact: boolean;
  scannedAt: number;
}

export interface MatchedFile {
  target: ScanTarget;
  fileName: string;
  score: number;
  exact: boolean;
}

export interface ScanMatchResult {
  matched: MatchedFile[];
  unmatchedFiles: string[];
  missingTargets: ScanTarget[];
  links: MediaLink[];
}

const FUZZY_THRESHOLD = 0.6;

function tokensOf(name: string): Set<string> {
  const base = name.replace(/\.[^.]+$/, '');
  return new Set(base.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean));
}

function dice(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let hit = 0;
  for (const t of a) if (b.has(t)) hit++;
  return (2 * hit) / (a.size + b.size);
}

/** Match picked filenames to catalog targets. Exact curated-filename
 * matches score 1; otherwise title+descriptor token Dice with a
 * greedy unique assignment (best score first, each file and target
 * used once). */
export function matchMediaFiles(fileNames: string[], catalog: ScanTarget[], now = Date.now()): ScanMatchResult {
  const files = fileNames.filter(isMediaFile);
  const fileByNorm = new Map<string, string>();
  for (const f of files) fileByNorm.set([...tokensOf(f)].sort().join(' '), f);

  const scored: Array<{ file: string; target: ScanTarget; score: number; exact: boolean }> = [];
  for (const target of catalog) {
    const exactName = target.videoFile ? fileByNorm.get([...tokensOf(target.videoFile)].sort().join(' ')) : undefined;
    if (exactName) {
      scored.push({ file: exactName, target, score: 1, exact: true });
      continue;
    }
    const targetTokens = new Set([...tokensOf(target.title), ...tokensOf(target.videoFile)]);
    for (const f of files) {
      const score = dice(tokensOf(f), targetTokens);
      if (score >= FUZZY_THRESHOLD) scored.push({ file: f, target, score, exact: false });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.file.localeCompare(b.file));
  const usedFiles = new Set<string>();
  const usedTargets = new Set<string>();
  const matched: MatchedFile[] = [];
  for (const s of scored) {
    if (usedFiles.has(s.file) || usedTargets.has(s.target.key)) continue;
    usedFiles.add(s.file);
    usedTargets.add(s.target.key);
    matched.push({ target: s.target, fileName: s.file, score: s.score, exact: s.exact });
  }
  matched.sort((a, b) => a.target.title.localeCompare(b.target.title));

  return {
    matched,
    unmatchedFiles: files.filter((f) => !usedFiles.has(f)),
    missingTargets: catalog.filter((t) => !usedTargets.has(t.key)),
    links: matched.map((m) => ({
      id: m.target.key,
      catalogKey: m.target.key,
      title: m.target.title,
      fileName: m.fileName,
      exact: m.exact,
      scannedAt: now
    }))
  };
}
