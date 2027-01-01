#!/usr/bin/env bun
/** Kata local daemon — scanner (T1 stub).
 *
 * Walks the fitness folder (default ~/Fitness), inventories media
 * files, optionally probes the first N files with yt-dlp for
 * title/duration, and writes catalog.local.json. The HTTP serve
 * mode (/catalog.json, jailed /media/<path>) lands in T2; the
 * catalog joins to the public metadata catalog by normalized
 * title/slug — bytes never leave the home network.
 */
import { readdir, stat, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { extname, join, relative } from 'node:path';

const MEDIA_EXTS = new Set(['.mp4', '.mkv', '.webm', '.mov', '.m4v', '.mp3', '.pdf']);

interface MediaFile {
  path: string;
  ext: string;
  sizeBytes: number;
  probe?: { title?: string; durationSec?: number; url?: string };
}

async function walk(dir: string, root: string, out: MediaFile[]): Promise<void> {
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
  for (const e of entries) {
    if (e.name.startsWith('.')) continue;
    const abs = join(dir, e.name);
    if (e.isDirectory()) {
      await walk(abs, root, out);
    } else if (e.isFile()) {
      const ext = extname(e.name).toLowerCase();
      if (!MEDIA_EXTS.has(ext)) continue;
      const st = await stat(abs).catch(() => null);
      out.push({ path: relative(root, abs), ext, sizeBytes: st?.size ?? 0 });
    }
  }
}

function probe(absPath: string): MediaFile['probe'] {
  const res = Bun.spawnSync(['yt-dlp', '-j', '--skip-download', '--no-warnings', '--', absPath], {
    stdout: 'pipe',
    stderr: 'pipe',
    timeout: 30_000
  });
  if (res.exitCode !== 0) return undefined;
  try {
    const j = JSON.parse(new TextDecoder().decode(res.stdout));
    return {
      title: typeof j.title === 'string' ? j.title : undefined,
      durationSec: typeof j.duration === 'number' ? Math.round(j.duration) : undefined,
      url: typeof j.webpage_url === 'string' ? j.webpage_url : undefined
    };
  } catch {
    return undefined;
  }
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const positional = args.filter((a) => !a.startsWith('--'));
  const root = positional[0] ? positional[0].replace(/^~/, homedir()) : join(homedir(), 'Fitness');
  const outIdx = args.indexOf('--out');
  const out = outIdx >= 0 && args[outIdx + 1] ? args[outIdx + 1] : join(process.cwd(), 'catalog.local.json');
  const probeIdx = args.indexOf('--probe');
  const probeCount = probeIdx >= 0 ? Number(args[probeIdx + 1]) || 0 : 0;

  const files: MediaFile[] = [];
  await walk(root, root, files);
  files.sort((a, b) => a.path.localeCompare(b.path));

  let probed = 0;
  if (probeCount > 0) {
    for (const f of files) {
      if (probed >= probeCount) break;
      f.probe = probe(join(root, f.path));
      probed++;
    }
  }

  const byExt: Record<string, number> = {};
  for (const f of files) byExt[f.ext] = (byExt[f.ext] ?? 0) + 1;

  await writeFile(out, JSON.stringify({ generatedAt: new Date().toISOString(), root, count: files.length, byExt, files }, null, 2));
  console.log(JSON.stringify({ root, files: files.length, byExt, probed, out }));
}

await main();
