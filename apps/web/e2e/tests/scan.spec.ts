import { expect, test } from './fixtures';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Media scan (Settings): picking a folder matches its videos to the
// curated Combat catalog (exact filename + fuzzy rename), lists the
// rest, and persists private device-local links only.
test('folder scan matches catalog videos and saves private links', async ({ page }) => {
  const dir = mkdtempSync(join(tmpdir(), 'kata-scan-'));
  for (const n of ['03 Combat 30 - Kick Start.mp4', 'Core Attack rip.mp4', 'random.mp4', 'notes.txt']) {
    writeFileSync(join(dir, n), '');
  }

  await page.goto('/settings');
  await expect(page.getByRole('heading', { name: 'Link your workout videos' })).toBeVisible();
  await page.locator('input[aria-label="Workout folder"]').setInputFiles(dir);

  await expect(page.getByText(/Matched 2 of 3 videos/)).toBeVisible();
  await expect(page.getByText(/COMBAT 30/).first()).toBeVisible();
  await expect(page.getByText(/similar name/)).toBeVisible();
  await expect(page.getByText(/random\.mp4/)).toBeVisible();

  await page.getByRole('button', { name: /Save links/ }).click();

  await expect
    .poll(async () =>
      page.evaluate(async () => {
        const db = await new Promise<IDBDatabase>((resolve, reject) => {
          const r = indexedDB.open('kata');
          r.onsuccess = () => resolve(r.result);
          r.onerror = () => reject(r.error);
        });
        const n = await new Promise<number>((resolve, reject) => {
          const r = db.transaction('mediaLinks').objectStore('mediaLinks').count();
          r.onsuccess = () => resolve(r.result);
          r.onerror = () => reject(r.error);
        });
        db.close();
        return n;
      })
    )
    .toBe(2);
});
