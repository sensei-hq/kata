<script lang="ts">
  import { isMediaFile, matchMediaFiles, type MediaLink, type ScanMatchResult, type ScanTarget } from '$lib/mediaScan';
  import { pickDirectory, supportsDirectoryPicker, type DirHandleLike } from '$lib/fsaccess';

  let {
    catalog,
    linked = [],
    onSave,
    onSkip = undefined
  }: {
    catalog: ScanTarget[];
    linked?: MediaLink[];
    onSave: (links: MediaLink[], dirHandle: DirHandleLike | null, files: File[]) => void | Promise<void>;
    onSkip?: () => void;
  } = $props();

  const pickerSupported = supportsDirectoryPicker();
  let result = $state<ScanMatchResult | null>(null);
  let scannedCount = $state(0);
  let scanning = $state(false);
  let error = $state('');
  let pickedDir: DirHandleLike | null = null;
  let pickedFiles: File[] = [];
  let fileInput: HTMLInputElement | null = null;

  $effect(() => {
    fileInput?.setAttribute('webkitdirectory', '');
  });

  async function walk(dir: DirHandleLike, depth: number): Promise<File[]> {
    if (depth > 3) return [];
    const out: File[] = [];
    try {
      for await (const entry of dir.values()) {
        if (out.length >= 2000) break;
        if (entry.kind === 'file' && isMediaFile(entry.name)) {
          const f = await entry.getFile().catch(() => null);
          if (f) out.push(f);
        } else if (entry.kind === 'directory' && !entry.name.startsWith('.')) {
          out.push(...(await walk(entry, depth + 1)));
        }
      }
    } catch {
      // Unreadable folder: keep whatever was collected so far.
    }
    return out;
  }

  function applyScan(mediaFiles: File[]) {
    const r = matchMediaFiles(mediaFiles.map((f) => f.name), catalog);
    scannedCount = r.matched.length + r.unmatchedFiles.length;
    result = r;
  }

  async function pickFolder() {
    scanning = true;
    error = '';
    try {
      const dir = await pickDirectory();
      pickedDir = dir;
      pickedFiles = await walk(dir, 0);
      applyScan(pickedFiles);
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') error = 'Could not read that folder — try again.';
    } finally {
      scanning = false;
    }
  }

  function onFiles(e: Event) {
    const input = e.target as HTMLInputElement;
    pickedDir = null;
    pickedFiles = [...(input.files ?? [])];
    applyScan(pickedFiles);
    input.value = '';
  }

  async function save() {
    if (result) await onSave(result.links, pickedDir, pickedFiles);
  }
</script>

<div class="card media-scan">
  <h3>Link your workout videos</h3>
  <p class="sub">
    Pick your fitness folder and we match its videos to your program catalog, on this device only. Nothing uploads and no
    media is copied — links remember filenames so your workouts can play from your own files.
  </p>
  {#if linked.length > 0}
    <p class="sub">{linked.length} catalog video{linked.length === 1 ? '' : 's'} linked on this device.</p>
  {/if}
  <div class="scan-actions">
    {#if pickerSupported}
      <button class="btn" onclick={pickFolder} disabled={scanning}>{scanning ? 'Scanning…' : 'Choose folder'}</button>
    {/if}
    <label class="btn2 scan-fallback">
      {pickerSupported ? 'or pick files' : 'Choose folder'}
      <input
        bind:this={fileInput}
        type="file"
        multiple
        accept="video/*,.mkv,.mp4,.mov,.webm,.m4v"
        aria-label="Workout folder"
        hidden
        onchange={onFiles}
      />
    </label>
  </div>
  {#if error}<p class="err">{error}</p>{/if}

  {#if result}
    <p class="scan-summary">Matched <b>{result.matched.length} of {scannedCount}</b> videos</p>
    {#if result.matched.length > 0}
      <ul class="scan-list">
        {#each result.matched as m}
          <li><b>{m.target.title}</b> <span class="sub">← {m.fileName}{#if !m.exact} · similar name{/if}</span></li>
        {/each}
      </ul>
    {:else}
      <p class="sub">No catalog matches in that pick — choose the folder holding your program videos.</p>
    {/if}
    {#if result.unmatchedFiles.length > 0}
      <p class="sub">
        Not in catalog yet: {result.unmatchedFiles.slice(0, 8).join(' · ')}{#if result.unmatchedFiles.length > 8}
          · +{result.unmatchedFiles.length - 8} more{/if}
      </p>
    {/if}
    {#if result.missingTargets.length > 0}
      <p class="sub">{result.missingTargets.length} catalog video{result.missingTargets.length === 1 ? '' : 's'} not found in this folder.</p>
    {/if}
    <div class="scan-actions">
      <button class="btn" onclick={save} disabled={result.matched.length === 0}>
        Save links{#if onSkip} &amp; continue{/if}
      </button>
      {#if onSkip}<button class="btn2" onclick={onSkip}>Skip for now</button>{/if}
    </div>
  {:else if onSkip}
    <div class="scan-actions">
      <button class="btn2" onclick={onSkip}>Skip for now</button>
    </div>
  {/if}
</div>

<style>
  .media-scan {
    max-width: 620px;
    margin: 0 auto;
  }
  .scan-actions {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    align-items: center;
    margin-top: 10px;
  }
  .scan-fallback {
    display: inline-flex;
    align-items: center;
    cursor: pointer;
  }
  .scan-summary {
    margin: 12px 0 4px;
  }
  .scan-list {
    margin: 4px 0 8px;
    padding-left: 18px;
  }
  .scan-list li {
    margin: 2px 0;
  }
</style>
