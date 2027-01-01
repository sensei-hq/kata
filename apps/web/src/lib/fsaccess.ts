/** Local video access via the File System Access API (Chrome/Edge on Mac).
 * The user grants the program folder (~/Fitness/Les Mills Combat) once;
 * the directory handle persists in IndexedDB and permission is re-requested
 * on return visits. Video bytes never leave the device — playback is via
 * object URL from the local file. Safari/iPhone has no showDirectoryPicker:
 * callers fall back to a single-file picker or filename-only timer mode.
 */

export const COVER_FILENAME = 'c59f8abff845d2ef3d9bf6764feec5a3.jpg';

export interface FileHandleLike {
  kind: 'file';
  name: string;
  getFile: () => Promise<File>;
}

export interface DirHandleLike {
  kind: 'directory';
  name: string;
  queryPermission?: (opts: { mode: 'read' }) => Promise<PermissionState>;
  requestPermission?: (opts: { mode: 'read' }) => Promise<PermissionState>;
  getFileHandle: (name: string) => Promise<FileHandleLike>;
  values: () => AsyncIterable<FileHandleLike | DirHandleLike>;
}

export function supportsDirectoryPicker(): boolean {
  return typeof window !== 'undefined' && 'showDirectoryPicker' in window;
}

export async function pickDirectory(): Promise<DirHandleLike> {
  const w = window as unknown as {
    showDirectoryPicker: (opts?: { id?: string; mode?: 'read' }) => Promise<DirHandleLike>;
  };
  return w.showDirectoryPicker({ id: 'kata-les-mills-combat', mode: 'read' });
}

/** True if we can read now. requestPermission needs a user gesture. */
export async function ensureReadPermission(handle: DirHandleLike, request = true): Promise<boolean> {
  if (!handle.queryPermission) return true;
  const state = await handle.queryPermission({ mode: 'read' });
  if (state === 'granted') return true;
  if (!request || !handle.requestPermission) return false;
  return (await handle.requestPermission({ mode: 'read' })) === 'granted';
}

export async function readFile(handle: DirHandleLike, filename: string): Promise<File | null> {
  try {
    const fh = await handle.getFileHandle(filename);
    return await fh.getFile();
  } catch {
    return null;
  }
}

/** Pick a cover image from folder filenames: exact known poster first,
 * then poster/cover-like names, then any image. Pure — unit-tested. */
export function pickCoverName(names: string[]): string | null {
  const images = names.filter((n) => /\.(jpe?g|png|webp)$/i.test(n));
  if (images.includes(COVER_FILENAME)) return COVER_FILENAME;
  const posterLike = images.find((n) => /poster|cover|front/i.test(n));
  return posterLike ?? images[0] ?? null;
}

/** Load the program cover from the granted folder root. Never bundled. */
export async function readCover(handle: DirHandleLike): Promise<File | null> {
  const direct = await readFile(handle, COVER_FILENAME);
  if (direct) return direct;
  const names: string[] = [];
  try {
    for await (const entry of handle.values()) {
      if (entry.kind === 'file') names.push(entry.name);
    }
  } catch {
    return null;
  }
  const name = pickCoverName(names);
  return name ? readFile(handle, name) : null;
}
