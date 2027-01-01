import { expect, test, type Page } from '@playwright/test';
import { completeMagicLinkSignIn, interceptAuthApi } from './simAuth';

// First-run flow (clean origin, no seeded session/profile/plan —
// imports '@playwright/test' directly): a new user starts with NO
// plan. Today leads with the baseline Fit Test card and tailored
// suggestions (Daily 108 stretch goal; folder-matched video
// programs). Nothing is planned until the user adopts a suggestion.

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2027-01-01T09:00:00') });
});

async function completeOnboarding(page: Page, email: string) {
  await interceptAuthApi(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await page.getByPlaceholder('you@example.com').fill(email);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText(/sign-in link to/)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Quick setup' })).toHaveCount(0);
  await completeMagicLinkSignIn(page, email);
  await expect(page.getByRole('heading', { name: 'Quick setup' })).toBeVisible();
  await page.getByPlaceholder('Your name').fill('First Timer');
  await page.getByRole('button', { name: /Male · Shao/ }).click();
  await page.getByPlaceholder('Years').fill('30');
  await page.getByPlaceholder('e.g. 175').fill('175');
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Save & start' }).click();
  await expect(page.getByRole('heading', { name: 'Quick setup' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Skip for now' }).click({ timeout: 4000 }).catch(() => {});
}

test('first run starts plan-less: baseline + stretch suggestion; adopting shows foundation', async ({ page }) => {
  await completeOnboarding(page, 'first@kata.test');
  await expect(page.getByText('No plan yet')).toBeVisible();
  await expect(page.getByRole('button', { name: /Weekly Fit Test due/ })).toBeVisible();
  await expect(page.getByText('Stretch goal')).toBeVisible();
  await expect(page.getByText('Daily 108')).toBeVisible();
  await expect(page.getByText('Les Mills Combat Hybrid')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Lunges, 0 of 108/ })).toHaveCount(0);
  await page.locator('.suggestion-card', { hasText: 'Daily 108' }).getByRole('button', { name: 'Add to plan' }).click();
  await expect(page.getByRole('button', { name: /Lunges, 0 of 108/ })).toBeVisible();
  await expect(page.getByText('Stretch goal')).toHaveCount(0);
});

test('folder matches suggest the mapped video program; adding starts it', async ({ page }) => {
  await completeOnboarding(page, 'scan@kata.test');
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((res, rej) => {
      const r = indexedDB.open('kata', 10);
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    const tx = db.transaction('mediaLinks', 'readwrite');
    const store = tx.objectStore('mediaLinks');
    for (const [i, title] of ['COMBAT 30', 'COMBAT 45'].entries()) {
      store.put({ id: `link${i}`, catalogKey: title, title, fileName: `${title}.mp4`, exact: true, scannedAt: 0 });
    }
    await new Promise<void>((res, rej) => { tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); });
    db.close();
  });
  await page.reload();
  await expect(page.getByText('Folder match', { exact: true })).toBeVisible();
  await expect(page.getByText('Les Mills Combat Hybrid')).toBeVisible();
  await expect(page.getByText(/videos in your folder/)).toBeVisible();
  await page.locator('.suggestion-card', { hasText: 'Les Mills Combat Hybrid' }).getByRole('button', { name: 'Add to plan' }).click();
  await expect(page.getByText('Folder match', { exact: true })).toHaveCount(0);
  await page.goto('/week');
  await expect(page.getByText(/COMBAT 30/).first()).toBeVisible();
});

test('baseline fit test drives a capability-matched starter plan with YouTube entry', async ({ page }) => {
  await completeOnboarding(page, 'capable@kata.test');
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((res, rej) => {
      const r = indexedDB.open('kata', 10);
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    const profiles = await new Promise<Array<{ userId: string }>>((res, rej) => {
      const r = db.transaction('profiles', 'readonly').objectStore('profiles').getAll();
      r.onsuccess = () => res(r.result as Array<{ userId: string }>);
      r.onerror = () => rej(r.error);
    });
    const tx = db.transaction('fitCheckIns', 'readwrite');
    tx.objectStore('fitCheckIns').put({
      id: 'fit-baseline-1', userId: profiles[0].userId, createdAt: 1, updatedAt: 1,
      day: '2027-01-01', values: { pushUps: 20, squats: 30 }, baseline: true
    });
    await new Promise<void>((res, rej) => { tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); });
    db.close();
  });
  await page.reload();
  await expect(page.getByText('Your starter plan')).toBeVisible();
  await expect(page.getByText(/Built from your baseline \(intermediate\)/)).toBeVisible();
  const befit = page.locator('.suggestion-card', { hasText: 'BeFit: 30-Day Six Pack Abs' });
  await expect(befit).toBeVisible();
  await expect(befit.getByRole('button', { name: 'Start on YouTube' })).toBeVisible();
  // Advanced Les Mills is above the intermediate level and no folder
  // was scanned, so it is not suggested.
  await expect(page.locator('.suggestion-card', { hasText: 'Les Mills Combat Hybrid' })).toHaveCount(0);
});

test('wizard answers persist on the profile', async ({ page }) => {
  await interceptAuthApi(page);
  await page.goto('/');
  await page.getByPlaceholder('you@example.com').fill('wiz@kata.test');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText(/sign-in link to wiz@kata\.test/)).toBeVisible();
  await completeMagicLinkSignIn(page, 'wiz@kata.test');
  await expect(page.getByRole('heading', { name: 'Quick setup' })).toBeVisible();
  await page.getByPlaceholder('Your name').fill('Wizard User');
  await page.getByRole('button', { name: /Male · Shao/ }).click();
  await page.getByPlaceholder('Years').fill('30');
  await page.getByPlaceholder('e.g. 175').fill('175');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Mostly sitting' }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Lose fat' }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Vegetarian' }).click();
  await page.getByPlaceholder('e.g. peanuts, dairy').fill('peanuts');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Knees' }).click();
  await page.getByRole('button', { name: '30 min' }).click();
  await page.getByRole('button', { name: 'Bands' }).click();
  await page.getByRole('button', { name: 'Save & start' }).click();
  await page.getByRole('button', { name: 'Skip for now' }).click({ timeout: 4000 }).catch(() => {});
  const profile = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((res, rej) => { const r = indexedDB.open('kata'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    const rows = await new Promise<Array<Record<string, unknown>>>((res, rej) => {
      const r = db.transaction('profiles', 'readonly').objectStore('profiles').getAll();
      r.onsuccess = () => res(r.result as Array<Record<string, unknown>>);
      r.onerror = () => rej(r.error);
    });
    db.close();
    return rows[0];
  });
  expect(profile.activityLevel).toBe('sedentary');
  expect(profile.goal).toBe('lose-fat');
  expect(profile.dietType).toBe('vegetarian');
  expect(profile.allergies).toBe('peanuts');
  expect(profile.problemAreas).toEqual(['knees']);
  expect(profile.minutesPerDay).toBe(30);
  expect(profile.equipment).toBe('bands');
});

test('weekly check-in asks continue/step up/step back and retargets suggestions', async ({ page }) => {
  await completeOnboarding(page, 'weekly@kata.test');
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((res, rej) => {
      const r = indexedDB.open('kata', 10);
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    const profiles = await new Promise<Array<{ userId: string }>>((res, rej) => {
      const r = db.transaction('profiles', 'readonly').objectStore('profiles').getAll();
      r.onsuccess = () => res(r.result as Array<{ userId: string }>);
      r.onerror = () => rej(r.error);
    });
    const tx = db.transaction('fitCheckIns', 'readwrite');
    const store = tx.objectStore('fitCheckIns');
    store.put({ id: 'fit-b', userId: profiles[0].userId, createdAt: 1, updatedAt: 1, day: '2027-01-01', values: { pushUps: 20, squats: 30 }, baseline: true });
    store.put({ id: 'fit-w', userId: profiles[0].userId, createdAt: 2, updatedAt: 2, day: '2027-01-01', values: { pushUps: 20, squats: 30 } });
    await new Promise<void>((res, rej) => { tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); });
    db.close();
  });
  await page.reload();
  await expect(page.getByText('How did that week feel?')).toBeVisible();
  await page.getByRole('button', { name: 'Step up' }).click();
  await expect(page.getByText('How did that week feel?')).toHaveCount(0);
  await expect(page.getByText(/Built from your baseline \(advanced\)/)).toBeVisible();
});
