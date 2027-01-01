import { expect, test } from './fixtures';
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Screen matrix row: History (/history). A synthetic session is
// imported (never personal data), listed, then deleted with confirm.
test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2027-01-01T09:00:00') });
  page.on('dialog', (d) => d.accept());
});

test('imported session lists in history and deletes', async ({ page }) => {
  const start = new Date('2027-01-05T07:00:00').getTime();
  const exp = {
    app: 'kata',
    exportVersion: 1,
    exportedAt: '2027-01-05T08:00:00.000Z',
    userId: 'local-jerry',
    sessions: [
      {
        id: 'e2e-history-1',
        userId: 'local-jerry',
        createdAt: start,
        updatedAt: start + 300_000,
        kind: 'daily108',
        day: '2027-01-05',
        startTs: start,
        endTs: start + 300_000,
        pauses: [],
        timezone: 'Asia/Kolkata',
        elapsedSec: 300,
        title: 'Lunges',
        status: 'completed',
        exerciseId: 'lunges',
        mode: 'planned',
        variant: 'Bodyweight · per leg',
        plannedSets: 3,
        plannedReps: 36,
        actualSets: 3,
        actualReps: 36
      }
    ],
    exerciseState: [],
    weights: []
  };
  const file = join(tmpdir(), `kata-history-${Date.now()}.json`);
  writeFileSync(file, JSON.stringify(exp));

  await page.goto('/settings');
  await page.locator('input[type="file"][accept="application/json"]').setInputFiles(file);
  await page.waitForURL((u) => u.pathname === '/');

  await page.goto('/history');
  await expect(page.getByText(/Jan 5, 2027/).first()).toBeVisible();
  await expect(page.getByText(/36 reps/).first()).toBeVisible();
  await page.getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText('No sessions yet.')).toBeVisible();
});
