import { expect, test } from './fixtures';

// Screen matrix rows: Daily 108 (/daily-108) + setup. Six cards at
// 0/108; lunges variation + weights carry over across reload
// (IndexedDB-backed exercise state).
test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2027-01-01T09:00:00') });
});

test('six cards listed; variant + load persist after reload', async ({ page }) => {
  await page.goto('/daily-108');
  for (const name of ['Surya Namaskar', 'Push-ups', 'Squats', 'Lunges', 'Pull-ups', 'Abs']) {
    await expect(page.getByText(name, { exact: true }).first()).toBeVisible();
  }
  await expect(page.getByText(/0 \/ 108|0\/108/).first()).toBeVisible();

  await page.getByRole('button', { name: /Lunges/ }).first().click();
  await expect(page.getByRole('heading', { name: 'Lunges' })).toBeVisible();
  await page.getByRole('button', { name: 'Walking', exact: true }).click();
  await page.getByRole('button', { name: 'Heavy', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Walking', exact: true })).toHaveClass(/\bon\b/);
  await expect(page.getByRole('button', { name: 'Heavy', exact: true })).toHaveClass(/\bon\b/);
  // Variant+load persist async (IndexedDB); wait for the write to
  // land so the reload below deterministically sees the marker.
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

  // Reload lands back on the activity screen (real route now):
  // setup re-initializes from the URL and variation + load persisted.
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Lunges' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Walking', exact: true })).toHaveClass(/\bon\b/);
  await expect(page.getByRole('button', { name: 'Heavy', exact: true })).toHaveClass(/\bon\b/);
});
