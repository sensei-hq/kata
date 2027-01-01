import { expect, test } from './fixtures';

// Screen: Activity (/activity?date&exercise|track&from). One screen
// replaces the old setup/session overlays: remembered defaults are
// editable inline, Start begins the session in place (URL unchanged),
// and Discard returns to the source surface (`from` param); the
// floating pill nav is how you leave a start page.
test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2027-01-01T09:00:00') });
});

test('exercise deep-link: reps-only setup, bout Stop-correct-Repeat-Done', async ({ page }) => {
  await page.goto('/activity?date=2027-01-01&exercise=lunges&from=/');
  await expect(page.getByRole('heading', { name: 'Lunges' })).toBeVisible();
  // Reps-only: no mode toggle, no sets controls; the target stepper
  // defaults to today's remaining (108 on a fresh profile).
  await expect(page.getByRole('button', { name: 'Open · capacity' })).toHaveCount(0);
  await expect(page.getByText('Planned sets')).toHaveCount(0);
  await expect(page.getByText('In how many sets?')).toHaveCount(0);
  const target = page.locator('.activity-controls .step .big');
  await expect(target).toHaveText('108');
  await page.getByRole('button', { name: 'More target reps' }).click();
  await expect(target).toHaveText('109');
  await page.getByRole('button', { name: 'Fewer target reps' }).click();
  await expect(target).toHaveText('108');

  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(page).toHaveURL(/\/activity\?/);
  await expect(page.getByRole('button', { name: 'Cancel', exact: true })).toBeVisible();
  await page.clock.fastForward(10_000); // voiced 10s Ready countdown
  await expect(page.getByRole('button', { name: 'Stop', exact: true })).toBeVisible();
  await expect(page.getByText(/remaining of 108/)).toBeVisible();
  await expect(page.locator('.activity-counter')).toHaveText('0');

  // Stop → correction (one bout = one set): correct to 3, Repeat logs
  // it and starts the next bout immediately; Done after a 0-rep bout
  // lands back on Today with the 3 counted.
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  await expect(page.getByText('In how many sets?')).toHaveCount(0);
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'More reps' }).click();
  await page.getByRole('button', { name: 'Repeat — another set' }).click();
  await expect(page.getByRole('button', { name: 'Stop', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('button', { name: /Lunges, 3 of 108/ })).toBeVisible();
});

test('single start runs 10s ready countdown; Cancel records nothing', async ({ page }) => {
  await page.goto('/activity?date=2027-01-01&exercise=lunges&from=/');
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Cancel', exact: true })).toBeVisible();
  await expect(page.getByText('Ready…')).toBeVisible();
  await page.clock.fastForward(4000);
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Stop', exact: true })).toHaveCount(0);
});

test('surya setup: stages pane cycles the preview, no variant chips', async ({ page }) => {
  await page.goto('/activity?date=2027-01-01&exercise=surya-namaskar&from=/');
  await expect(page.locator('.surya-sanskrit')).toHaveText('Pranamasana');
  await expect(page.getByRole('button', { name: 'Full sequence' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Half / modified' })).toHaveCount(0);
  const rows = page.locator('.surya-tab');
  await expect(rows).toHaveCount(12);
  await expect(rows.nth(0)).toHaveAttribute('aria-pressed', 'true');
  await rows.nth(3).click();
  await expect(rows.nth(3)).toHaveAttribute('aria-pressed', 'true');
  await expect(rows.nth(0)).toHaveAttribute('aria-pressed', 'false');
});

test('today exercise row taps through to the activity screen', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Lunges, 0 of 108/ }).click();
  await expect(page).toHaveURL(/\/activity\?.*exercise=lunges/);
  await expect(page.getByRole('heading', { name: 'Lunges' })).toBeVisible();
});

test('surya activity session shows stage 1 and round counter', async ({ page }) => {
  await page.goto('/activity?date=2027-01-01&exercise=surya-namaskar&from=/');
  await expect(page.locator('.surya-sanskrit')).toHaveText('Pranamasana');
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await page.clock.fastForward(10_000); // Surya's 10s Ready·Set·Go countdown
  await expect(page.getByText(/round 1/).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Stop', exact: true })).toBeVisible();
});

test('exercise start page reuses pill nav (no Back button)', async ({ page }) => {
  await page.goto('/activity?date=2027-01-01&exercise=lunges&from=/week');
  await expect(page.getByRole('heading', { name: 'Lunges' })).toBeVisible();
  await expect(page.getByRole('button', { name: /‹ Back/ })).toHaveCount(0);
  await page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'Week' }).click();
  await expect(page).toHaveURL(/\/week$/);
});

test('video track: Week Start lands on ready panel, Start opens session, Discard returns', async ({ page }) => {
  await page.clock.install({ time: new Date('2027-01-05T09:00:00') });
  await page.goto('/week');
  await page.getByRole('button', { name: /HIIT: Power, scheduled — open track/ }).click();

  await expect(page).toHaveURL(/\/activity\?date=2027-01-05&track=/);
  await expect(page.getByRole('heading', { name: 'HIIT: Power' })).toBeVisible();

  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await page.clock.fastForward(10_000); // voiced 10s Ready countdown
  await page.mouse.move(640, 300); // reveal auto-hiding overlay controls
  await expect(page.getByRole('button', { name: /Stop & log/ })).toBeVisible();

  await page.getByRole('button', { name: 'Discard', exact: true }).click();
  await expect(page).toHaveURL(/\/week$/);
});
