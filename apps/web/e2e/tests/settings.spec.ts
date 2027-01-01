import { expect, test } from './fixtures';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Screen matrix row: Settings (/settings) portability (R-11-9).
// Seed a marker (lunges Walking + Heavy load), export, reset,
// import, and verify the marker is restored.
test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2027-01-01T09:00:00') });
  page.on('dialog', (d) => d.accept());
});

test('export → reset → import restores state', async ({ page }) => {
  await page.goto('/daily-108');
  await page.getByRole('button', { name: /Lunges/ }).first().click();
  await page.getByRole('button', { name: 'Walking', exact: true }).click();
  await page.getByRole('button', { name: 'Heavy', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Walking', exact: true })).toHaveClass(/\bon\b/);
  await expect(page.getByRole('button', { name: 'Heavy', exact: true })).toHaveClass(/\bon\b/);
  // Variant+load persist async; wait for the IndexedDB write to land
  // so the export below deterministically contains the marker.
  await page.waitForFunction(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('kata');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const rows = await new Promise<Array<{ id: string; variant?: string }>>((resolve, reject) => {
      const req = db.transaction('exerciseState', 'readonly').objectStore('exerciseState').getAll();
      req.onsuccess = () => resolve(req.result as Array<{ id: string; variant?: string }>);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return rows.find((r) => r.id === 'lunges')?.variant === 'Walking · Heavy';
  });

  await page.goto('/settings');
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export JSON' }).click();
  const download = await downloadPromise;
  const file = join(tmpdir(), `kata-export-${Date.now()}.json`);
  await download.saveAs(file);

  await page.getByRole('button', { name: 'Reset all data' }).click();
  // Reset completes by reloading state and navigating to Today;
  // wait for that signal before navigating away (same race as import).
  await page.waitForURL((u) => u.pathname === '/');

  // Reset is a blank slate: no plan is auto-seeded (first-run state).
  await page.goto('/');
  await expect(page.getByText('No plan yet')).toBeVisible();
  await expect(page.getByText('Stretch goal')).toBeVisible();

  await page.goto('/settings');
  await page.locator('input[type="file"][accept="application/json"]').setInputFiles(file);
  // Import completes by navigating to Today; wait for that signal
  // before navigating away (a goto mid-import would abort it).
  await page.waitForURL((u) => u.pathname === '/');

  await page.goto('/daily-108');
  await page.getByRole('button', { name: /Lunges/ }).first().click();
  await expect(page.getByRole('button', { name: 'Walking', exact: true })).toHaveClass(/\bon\b/);
  await expect(page.getByRole('button', { name: 'Heavy', exact: true })).toHaveClass(/\bon\b/);
});
