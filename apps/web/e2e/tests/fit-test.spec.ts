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
  for (let i = 0; i < 20 && !saved; i++) {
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
