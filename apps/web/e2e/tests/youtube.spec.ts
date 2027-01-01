import { expect, test } from './fixtures';

// YouTube programs: no local file → Start on YouTube opens YouTube
// externally and starts the session timer here; when the typical
// session length elapses the workout auto-completes and logs. A
// scanned local download linked to the catalog plays inline instead.

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2027-01-01T09:00:00') });
});

test('external youtube session auto-completes when the timer finishes', async ({ page }) => {
  await page.goto('/programs/befit-30-day-six-pack-abs');
  await expect(page.getByRole('button', { name: 'Start on YouTube' })).toBeVisible();
  const popupPromise = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Start on YouTube' }).click();
  const popup = await popupPromise;
  expect(popup.url()).toContain('youtube.com/results?search_query=BeFit');
  await expect(page.getByText(/Playing on YouTube/)).toBeVisible();
  await page.clock.fastForward(31 * 60 * 1000); // BeFit sessions are marked 30 min
  await expect
    .poll(async () =>
      page.evaluate(async () => {
        const db = await new Promise<IDBDatabase>((res, rej) => {
          const r = indexedDB.open('kata');
          r.onsuccess = () => res(r.result);
          r.onerror = () => rej(r.error);
        });
        const rows = await new Promise<Array<{ trackId?: string; status?: string }>>((res, rej) => {
          const r = db.transaction('sessions').objectStore('sessions').getAll();
          r.onsuccess = () => res(r.result as Array<{ trackId?: string; status?: string }>);
          r.onerror = () => rej(r.error);
        });
        db.close();
        return rows.some((s) => s.trackId === 'yt-befit-30-day-six-pack-abs' && s.status === 'completed');
      })
    )
    .toBe(true);
});

test('linked local video plays inline instead of opening YouTube', async ({ page }) => {
  await page.goto('/programs/befit-30-day-six-pack-abs');
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((res, rej) => {
      const r = indexedDB.open('kata', 10);
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    const tx = db.transaction('mediaLinks', 'readwrite');
    tx.objectStore('mediaLinks').put({
      id: 'yt-link-1', catalogKey: 'BeFit: 30-Day Six Pack Abs',
      title: 'BeFit: 30-Day Six Pack Abs', fileName: 'befit-six-pack.mp4', exact: false, scannedAt: 0
    });
    await new Promise<void>((res, rej) => { tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); });
    db.close();
  });
  await page.reload();
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
  await expect(page.getByText(/Linked video: befit-six-pack\.mp4/)).toBeVisible();
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Grant video folder' })).toBeVisible();
});

test('add a private youtube playlist by link, gaps inferred, then play externally', async ({ page }) => {
  await page.goto('/programs');
  await page.getByRole('button', { name: 'Add a YouTube playlist' }).click();
  await page.getByPlaceholder('Paste a YouTube playlist link').fill('https://www.youtube.com/playlist?list=PLtest1234567890');
  await page.getByPlaceholder('Playlist title').fill('Morning Mobility 30 minute');
  await expect(page.getByLabel('Typical session minutes')).toHaveValue('30');
  await page.getByPlaceholder('Who made this playlist?').fill('Mobility Channel');
  await page.getByRole('button', { name: 'Someone else’s playlist' }).click();
  await expect(page.getByRole('button', { name: 'Keep private' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Save playlist' }).click();
  await expect(page.getByText(/saved privately/)).toBeVisible();
  await page.locator('.program-card', { hasText: 'Morning Mobility 30 minute' }).getByRole('button', { name: 'Details' }).click();
  await expect(page.getByRole('button', { name: 'Start on YouTube' })).toBeVisible();
  const popupPromise = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Start on YouTube' }).click();
  const popup = await popupPromise;
  expect(popup.url()).toContain('list=PLtest1234567890');
  await expect(page.getByText(/Playing on YouTube/)).toBeVisible();
  await page.clock.fastForward(31 * 60 * 1000);
  await expect
    .poll(async () =>
      page.evaluate(async () => {
        const db = await new Promise<IDBDatabase>((res, rej) => {
          const r = indexedDB.open('kata');
          r.onsuccess = () => res(r.result);
          r.onerror = () => rej(r.error);
        });
        const rows = await new Promise<Array<{ trackId?: string; status?: string }>>((res, rej) => {
          const r = db.transaction('sessions').objectStore('sessions').getAll();
          r.onsuccess = () => res(r.result as Array<{ trackId?: string; status?: string }>);
          r.onerror = () => rej(r.error);
        });
        db.close();
        return rows.some((s) => s.trackId?.startsWith('yt-') && s.status === 'completed');
      })
    )
    .toBe(true);
  await page.goto('/programs');
  await expect(page.locator('.program-card', { hasText: 'BeFit' }).getByText(/~30 min sessions/)).toBeVisible();
});

test('sharing to the public catalog requires confirming the playlist is public', async ({ page }) => {
  await page.goto('/programs');
  await page.getByRole('button', { name: 'Add a YouTube playlist' }).click();
  await page.getByPlaceholder('Paste a YouTube playlist link').fill('https://www.youtube.com/playlist?list=PLpublic123456');
  await page.getByPlaceholder('Playlist title').fill('Public Strength Workouts');
  await page.getByRole('button', { name: 'Someone else’s playlist' }).click();
  await page.getByRole('button', { name: 'Share to catalog' }).click();
  await page.getByRole('button', { name: 'Save playlist' }).click();
  await expect(page.getByText(/Confirm this is a public playlist/)).toBeVisible();
  await page.getByLabel(/This is a public playlist/).click();
  await page.getByRole('button', { name: 'Save playlist' }).click();
  await expect(page.getByText(/marked for the public catalog/)).toBeVisible();
  const meta = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((res, rej) => {
      const r = indexedDB.open('kata');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    const rows = await new Promise<Array<{ youtube?: { playlistId: string; visibility: string } }>>((res, rej) => {
      const r = db.transaction('programs').objectStore('programs').getAll();
      r.onsuccess = () => res(r.result as Array<{ youtube?: { playlistId: string; visibility: string } }>);
      r.onerror = () => rej(r.error);
    });
    db.close();
    return rows.find((p) => p.youtube?.playlistId === 'PLpublic123456')?.youtube?.visibility;
  });
  expect(meta).toBe('public-catalog');
});

test('fetching playlist info enriches the form and builds a video calendar', async ({ page }) => {
  // Auto-fill calls the same-origin Worker proxy (/api/yt/*); the key
  // itself is server-side (Cloudflare secret) and never in the client.
  await page.route('**/api/yt/**', async (route) => {
    const url = route.request().url();
    if (url.includes('/playlists?')) {
      return route.fulfill({ json: { items: [{ snippet: { title: '30 Day Mobility Challenge', channelTitle: 'Mobility Channel' } }] } });
    }
    if (url.includes('/playlistItems?')) {
      return route.fulfill({
        json: {
          items: [
            { snippet: { title: 'Day 1 Flow', resourceId: { videoId: 'v1111111111' } } },
            { snippet: { title: 'Day 2 Flow', resourceId: { videoId: 'v2222222222' } } },
            { snippet: { title: 'Day 3 Flow', resourceId: { videoId: 'v3333333333' } } }
          ]
        }
      });
    }
    if (url.includes('/videos?')) {
      return route.fulfill({
        json: {
          items: [
            { id: 'v1111111111', contentDetails: { duration: 'PT10M' } },
            { id: 'v2222222222', contentDetails: { duration: 'PT15M' } },
            { id: 'v3333333333', contentDetails: { duration: 'PT30M' } }
          ]
        }
      });
    }
    return route.fulfill({ status: 404, body: '{}' });
  });
  await page.goto('/programs');
  await page.getByRole('button', { name: 'Add a YouTube playlist' }).click();
  await page.getByPlaceholder('Paste a YouTube playlist link').fill('https://www.youtube.com/playlist?list=PLenrich1234567');
  await page.getByRole('button', { name: 'Fetch playlist info' }).click();
  await expect(page.getByText(/Found “30 Day Mobility Challenge” · 3 videos/)).toBeVisible();
  await expect(page.getByPlaceholder('Playlist title')).toHaveValue('30 Day Mobility Challenge');
  await expect(page.getByPlaceholder('Who made this playlist?')).toHaveValue('Mobility Channel');
  await expect(page.getByLabel('Typical session minutes')).toHaveValue('15');
  await page.getByRole('button', { name: 'Save playlist' }).click();
  await expect(page.getByText(/Calendar: 3 video days/)).toBeVisible();
  await page.locator('.program-card', { hasText: '30 Day Mobility Challenge' }).getByRole('button', { name: 'Details' }).click();
  await expect(page.getByText('Calendar — 3 videos')).toBeVisible();
  await expect(page.getByText('Day 1 Flow')).toBeVisible();
  await expect(page.getByText('Day 3 Flow')).toBeVisible();
  const href = await page.getByRole('link', { name: 'Play' }).first().getAttribute('href');
  expect(href).toContain('watch?v=v1111111111&list=PLenrich1234567&index=1');
});
