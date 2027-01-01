import { expect, test } from './fixtures';

// Interval timer: Tabata prep -> work/rest phases over the chibi loop,
// auto-completing and logging rounds; builder exercises with an
// interval format deep-link into the timer prefilled.

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2027-01-01T09:00:00') });
});

test('tabata timer runs prep/work phases and logs completion', async ({ page }) => {
  await page.goto('/timer');
  await expect(page.getByRole('heading', { name: /Interval timer/ })).toBeVisible();
  await expect(page.getByText('Get ready')).toBeVisible();
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await page.clock.fastForward(4000);
  await expect(page.getByText('Work', { exact: true })).toBeVisible();
  await expect(page.locator('.interval-count')).toHaveText('0:19');
  await page.clock.fastForward(20 * 1000);
  await expect(page.getByText('Rest', { exact: true })).toBeVisible();
  await page.clock.fastForward(220 * 1000);
  await expect(page.getByText('Done', { exact: true })).toBeVisible();
  await expect
    .poll(async () =>
      page.evaluate(async () => {
        const db = await new Promise<IDBDatabase>((res, rej) => {
          const r = indexedDB.open('kata');
          r.onsuccess = () => res(r.result);
          r.onerror = () => rej(r.error);
        });
        const rows = await new Promise<Array<{ exerciseId?: string; actualSets?: number; plannedReps?: number }>>((res, rej) => {
          const r = db.transaction('sessions').objectStore('sessions').getAll();
          r.onsuccess = () => res(r.result as Array<{ exerciseId?: string; actualSets?: number; plannedReps?: number }>);
          r.onerror = () => rej(r.error);
        });
        db.close();
        return rows.some((s) => s.exerciseId === 'push-ups' && s.actualSets === 8 && s.plannedReps === 0);
      })
    )
    .toBe(true);
});

test('builder interval exercise deep-links into a prefilled timer', async ({ page }) => {
  await page.goto('/builder');
  await page.getByPlaceholder('e.g. Morning strength').fill('Tabata Legs');
  await page.getByPlaceholder('Name or muscle…').fill('squats');
  await page.locator('.builder-row', { hasText: 'Squats' }).getByRole('button', { name: 'Add' }).click();
  await page.locator('.builder-ex', { hasText: 'Squats' }).getByRole('button', { name: 'Tabata' }).click();
  await page.getByRole('button', { name: 'Save workout' }).click();
  await expect(page.getByText(/Intervals 20s work · 10s rest · 8 rounds/)).toBeVisible();
  await page.getByRole('button', { name: 'Timer' }).click();
  await expect(page.getByRole('heading', { name: /Interval timer/ })).toBeVisible();
  await expect(page.getByLabel('Timer exercise')).toHaveValue('daily-squats');
  await expect(page.locator('.interval-count')).toHaveText('0:03');
});
