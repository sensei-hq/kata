import { expect, test } from './fixtures';

// Screen matrix row: Fit Test (/fit-test). Baseline wizard on the
// staged StartSurface: start, enter a weight, step the rail through
// to Review, save. No fake clock here: the multi-step flow's clicks
// starve on frozen animation frames, and the flow is
// date-independent (baseline is always today).

test('baseline check-in saves and clears due state', async ({ page }) => {
  await page.goto('/fit-test');
  await expect(page.getByRole('heading', { name: 'Scale' }).first()).toBeVisible();
  await page.locator('input[type="number"]').first().fill('80');

  // dispatchEvent clicks: a plain click() hangs on Playwright's
  // stability wait at the last perf step (detaching button row).
  // The preview header title is the sync point between steps (the
  // rail shows groups; header titles change every step).
  const stageTitle = async () =>
    page.locator('.surya-sanskrit').first().textContent();
  let prev = await stageTitle();
  let saved = false;
  for (let i = 0; i < 40 && !saved; i++) {
    const save = page.getByRole('button', { name: 'Save check-in' });
    if ((await save.count()) > 0) {
      await save.dispatchEvent('click');
      saved = true;
      break;
    }
    await page
      .getByRole('button', { name: /^(Next|Done \/ skip ›)$/ })
      .first()
      .dispatchEvent('click');
    try {
      await expect.poll(stageTitle, { timeout: 2000 }).not.toBe(prev);
      prev = await stageTitle();
    } catch {
      // Lost dispatch (observed at the last perf step): the loop
      // re-checks for Save and re-dispatches instead of failing.
    }
  }
  expect(saved).toBe(true);
  await expect(page.getByText(/Last check-in/).first()).toBeVisible();
  await expect(page.getByText(/baseline/).first()).toBeVisible();
});

async function stageTitle(page: import('@playwright/test').Page) {
  return page.locator('.surya-sanskrit').first().textContent();
}

async function advanceTo(page: import('@playwright/test').Page, title: string) {
  for (let i = 0; i < 40; i++) {
    if ((await stageTitle(page)) === title) return;
    await page.getByRole('button', { name: /^(Next|Done \/ skip ›)$/ }).first().dispatchEvent('click');
    await page.waitForTimeout(200);
  }
  throw new Error(`never reached stage ${title}`);
}

async function readCheckIns(page: import('@playwright/test').Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((res, rej) => { const r = indexedDB.open('kata'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    const rows = await new Promise<Array<Record<string, any>>>((res, rej) => { const r = db.transaction('fitCheckIns').objectStore('fitCheckIns').getAll(); r.onsuccess = () => res(r.result as Array<Record<string, any>>); r.onerror = () => rej(r.error); });
    db.close();
    return rows;
  });
}

test('interrupted fit test persists up to plank, dead hang opens at zero, reload resumes', async ({ page }) => {
  await page.goto('/fit-test');
  await expect(page.getByRole('heading', { name: 'Scale' }).first()).toBeVisible();
  await page.locator('input[type="number"]').first().fill('80');

  await advanceTo(page, 'Plank hold');
  await page.getByRole('button', { name: 'Start timer' }).click();
  await expect(page.locator('.fit-timer').first()).toContainText('Ready');
  await page.waitForTimeout(11_500);
  await page.getByRole('button', { name: 'Stop & record' }).click();
  await expect(page.getByText(/Saved on this device/).first()).toBeVisible();

  // No Save pressed — the check-in must already be persisted locally
  // with everything entered so far (weight + plank). Poll for the
  // plank write itself: the Saved line may come from an earlier
  // stage-entry persist.
  await expect.poll(async () => {
    const rows = await readCheckIns(page);
    return rows.find((r) => r.values?.plankSec >= 1)?.values.plankSec ?? 0;
  }, { timeout: 5000 }).toBeGreaterThanOrEqual(1);
  const rows = await readCheckIns(page);
  const rec = rows[rows.length - 1];
  expect(rec.values.weightKg).toBeCloseTo(36.29, 1);
  expect(rec.values.plankSec).toBeGreaterThanOrEqual(1);
  expect(rec.timings?.plankSec?.startedAt).toBeGreaterThan(0);
  expect(rec.timings?.plankSec?.stoppedAt).toBeGreaterThanOrEqual(rec.timings.plankSec.startedAt);

  // Next stage opens clean: dead hang must not inherit plank's seconds.
  await advanceTo(page, 'Dead hang');
  await expect(page.locator('.fit-timer').first()).toHaveText('0s');

  // Interruption: reload mid-flow, draft resumes where it left off.
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Scale' }).first()).toBeVisible();
  await advanceTo(page, 'Plank hold');
  // Unit is an in-field badge (aria-hidden), not part of the label.
  const plankVal = await page.getByRole('spinbutton', { name: /Plank hold/ }).inputValue();
  expect(Number(plankVal)).toBeGreaterThanOrEqual(1);
});

test('side header pinned at top, no sound toggle, Stop during countdown silences beeps', async ({ page }) => {
  await page.goto('/fit-test');
  await expect(page.getByRole('heading', { name: 'Scale' }).first()).toBeVisible();
  await page.locator('input[type="number"]').first().fill('80');
  await advanceTo(page, 'Plank hold');

  // Header (Weekly/Baseline Fit Test + Saved line) sits at the top of
  // the right column, not vertically centered with the controls.
  const offset = await page.evaluate(() => {
    const side = document.querySelector('.fit-h .start-side')?.getBoundingClientRect();
    const head = document.querySelector('.fit-h .start-side > .tag')?.getBoundingClientRect();
    return side && head ? head.top - side.top : -1;
  });
  expect(offset).toBeGreaterThanOrEqual(0);
  expect(offset).toBeLessThan(40);
  await expect(page.getByText(/Saved on this device/).first()).toBeVisible();

  // Sound toggle lives in Config, not on the Fit Test timer row.
  await expect(page.getByRole('button', { name: /Sound on|Muted/ })).toHaveCount(0);

  // Beep countdowns: count oscillator creations. Cues must be
  // sounding before Stop (>=2 in 1.5s), and NO new cue may be
  // created after Stop (live-beep cut itself is unit-proven in
  // sound.test.ts; here we prove no further cues fire).
  await page.evaluate(() => {
    const w = window as unknown as { __oscCreated: number };
    w.__oscCreated = 0;
    const orig = AudioContext.prototype.createOscillator;
    AudioContext.prototype.createOscillator = function () {
      w.__oscCreated += 1;
      return orig.call(this);
    };
  });
  await page.getByRole('button', { name: 'Start timer' }).click();
  await expect(page.locator('.fit-timer').first()).toContainText('Ready');
  await expect.poll(
    () => page.evaluate(() => (window as unknown as { __oscCreated: number }).__oscCreated),
    { timeout: 5000 }
  ).toBeGreaterThanOrEqual(2);
  await page.getByRole('button', { name: 'Stop & record' }).click();
  const atStop = await page.evaluate(() => (window as unknown as { __oscCreated: number }).__oscCreated);
  await page.waitForTimeout(3500);
  expect(await page.evaluate(() => (window as unknown as { __oscCreated: number }).__oscCreated)).toBe(atStop);
});

test('mile walk accepts mm:ss, shows mph, persists seconds', async ({ page }) => {
  await page.goto('/fit-test');
  await expect(page.getByRole('heading', { name: 'Scale' }).first()).toBeVisible();
  await advanceTo(page, '1-mile walk/run');
  await page.getByPlaceholder('17:00').fill('17:00');
  await expect(page.getByText(/mph over 1 mile/)).toBeVisible();
  await page.getByRole('button', { name: 'Outdoor' }).click();
  await page.getByRole('spinbutton', { name: 'Speed', exact: true }).fill('4');
  await advanceTo(page, 'Review');
  await expect.poll(async () => {
    const rows = await readCheckIns(page);
    return rows.find((r) => r.values?.mileSec != null)?.values.mileSec ?? 0;
  }, { timeout: 5000 }).toBe(1020);
  const mileRec = (await readCheckIns(page)).find((r) => r.values?.mileSec != null);
  expect(mileRec.variants?.mileSec).toBe('outdoor · 4 mph');
});

test('resting HR first, level stepper, and recovery HR persist', async ({ page }) => {
  await page.goto('/fit-test');
  await expect(page.getByRole('heading', { name: 'Scale' }).first()).toBeVisible();

  // Resting HR is the first performance stage, before Push-ups.
  await advanceTo(page, 'Resting heart rate');
  await page.getByRole('spinbutton', { name: /Resting heart rate/ }).fill('62');
  await advanceTo(page, 'Push-ups');
  await expect.poll(async () =>
    (await readCheckIns(page)).find((r) => r.values?.restingHr != null)?.values.restingHr ?? 0,
  { timeout: 5000 }).toBe(62);

  // Level stepper: two steps from entry (0) lands on level 2.
  await page.getByRole('button', { name: 'Next level' }).click();
  await page.getByRole('button', { name: 'Next level' }).click();
  await expect.poll(async () =>
    (await readCheckIns(page)).find((r) => r.levels?.pushUps != null)?.levels.pushUps ?? -1,
  { timeout: 5000 }).toBe(2);
  const rec = (await readCheckIns(page)).find((r) => r.levels?.pushUps != null);
  expect(rec.variants?.pushUps).toBe('Standard');

  // Recovery after plank: enter HR above the resting target zone.
  await advanceTo(page, 'Plank hold');
  await page.getByRole('button', { name: 'Start timer' }).click();
  await page.waitForTimeout(11_500);
  await page.getByRole('button', { name: 'Stop & record' }).click();
  await advanceTo(page, 'Rest after Plank hold');
  await page.getByRole('spinbutton', { name: /Heart rate now/ }).fill('65');
  await expect(page.getByText(/Near resting/)).toBeVisible();
  await advanceTo(page, 'Dead hang');
  await expect.poll(async () =>
    (await readCheckIns(page)).find((r) => r.postHr?.plankSec != null)?.postHr.plankSec ?? 0,
  { timeout: 5000 }).toBe(65);
});

test('scale extended body comp persists; computed fat/lean mass shows', async ({ page }) => {
  await page.goto('/fit-test');
  await expect(page.getByRole('heading', { name: 'Scale' }).first()).toBeVisible();
  await page.locator('input[type="number"]').first().fill('80');
  await page.getByRole('spinbutton', { name: /Body fat/ }).fill('25');
  await expect(page.getByText(/Fat mass/)).toBeVisible();
  await page.getByRole('spinbutton', { name: /Subcutaneous fat/ }).fill('18.5');
  await page.getByRole('spinbutton', { name: /Bone mass/ }).fill('6.2');
  await advanceTo(page, 'Neck');
  await expect.poll(async () =>
    (await readCheckIns(page)).find((r) => r.values?.subcutaneousFatPct != null)?.values.subcutaneousFatPct ?? 0,
  { timeout: 5000 }).toBe(18.5);
  const rec = (await readCheckIns(page)).find((r) => r.values?.boneMassKg != null);
  expect(rec.values.boneMassKg).toBeCloseTo(6.2 / 2.20462, 1);
});

test('units are profile-global: settings change shows in fit test', async ({ page }) => {
  await page.goto('/settings');
  await page.getByRole('radio', { name: 'Metric · kg/cm/km' }).click();
  await expect.poll(async () => page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((res, rej) => {
      const r = indexedDB.open('kata');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    const rows = await new Promise<unknown[]>((res, rej) => {
      const q = db.transaction('profiles').objectStore('profiles').getAll();
      q.onsuccess = () => res(q.result as unknown[]);
      q.onerror = () => rej(q.error);
    });
    return (rows[0] as { units?: { weight?: string } } | undefined)?.units?.weight ?? '';
  }), { timeout: 5000 }).toBe('kg');
  await page.goto('/fit-test');
  const checked = await page.getByRole('radiogroup', { name: 'Weight unit' }).getByRole('radio', { name: 'kg' }).getAttribute('aria-checked');
  expect(checked).toBe('true');
});

test('ready countdown: cancel during ready records nothing', async ({ page }) => {
  await page.goto('/fit-test');
  await expect(page.getByRole('heading', { name: 'Scale' }).first()).toBeVisible();
  await advanceTo(page, 'Plank hold');
  await page.getByRole('button', { name: 'Start timer' }).click();
  await expect(page.locator('.fit-timer').first()).toContainText('Ready');
  await page.waitForTimeout(1200);
  await page.getByRole('button', { name: 'Stop & record' }).click();
  await advanceTo(page, 'Dead hang');
  const rows = await readCheckIns(page);
  expect(rows.every((r) => r.values?.plankSec == null)).toBe(true);
  await expect(page.locator('.fit-timer').first()).toHaveText('0s');
});
