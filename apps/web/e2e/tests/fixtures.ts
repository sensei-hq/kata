import { test as base, expect } from '@playwright/test';

// Shared test fixture: seeds the two dummy users (Shao + Lin) into
// IndexedDB before first navigation (put-if-absent) and signs in
// as Shao via the cached session, so specs that are not about
// onboarding/users start past the sign-in gate. Jerry's real
// profile/data is never seeded or touched here — e2e contexts are
// throwaway. The onboarding/users specs import '@playwright/test'
// directly to exercise the real gate flows. Store list/version
// must stay in sync with src/lib/db.ts (ALL_STORES, DB_VERSION).

const STORES = [
  'sessions', 'exerciseState', 'weights', 'trackSettings', 'avatarSettings',
  'avatarSnapshots', 'programs', 'plans', 'fitCheckIns', 'fitSettings',
  'dietSettings', 'mealTemplates', 'dietLogs', 'profiles',
  'fileHandles', 'avatarPhoto', 'dietPhoto', 'profilePhotos', 'mediaLinks'
];

export const test = base.extend({
  page: async ({ page }, use) => {
    await page.addInitScript((stores) => {
      try { localStorage.setItem('kata-session', 'shao@kata.test'); } catch { /* private mode */ }
      const req = indexedDB.open('kata', 10);
      req.onupgradeneeded = () => {
        const db = req.result;
        for (const name of stores) {
          if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction(['profiles', 'plans'], 'readwrite');
        const store = tx.objectStore('profiles');
        // Adopted starter plan (first-run now starts plan-less; specs
        // that assume a plan seed it explicitly, put-if-absent).
        const planStore = tx.objectStore('plans');
        const getPlans = planStore.getAll();
        getPlans.onsuccess = () => {
          if (getPlans.result.length === 0) {
            planStore.put({
              id: 'c84b1f27-93a0-4d6e-b512-7e9a03d48c61', name: 'My Plan',
              programIds: ['a17d4e90-5c62-4b3f-8d44-91e0c6f2b7a5', '6f3a9c2e-1b4d-4e8a-9c01-2d5f7a8b3e10'],
              entries: [
                { programId: 'a17d4e90-5c62-4b3f-8d44-91e0c6f2b7a5', role: 'foundation', startDate: '2027-01-01' },
                { programId: '6f3a9c2e-1b4d-4e8a-9c01-2d5f7a8b3e10', role: 'block', durationDays: 60, startDate: '2027-01-04', status: 'active' }
              ],
              userId: 'u-9e0178c1', createdAt: 0, updatedAt: 0
            });
          }
        };
        const getAll = store.getAll();
        getAll.onsuccess = () => {
          if (getAll.result.length === 0) {
            store.put({
              id: 'u-9e0178c1', userId: 'u-9e0178c1', name: 'Shao',
              email: 'shao@kata.test', gender: 'male', ageYears: 30, heightCm: 178, createdAt: 0, updatedAt: 0
            });
            store.put({
              id: 'u-de552d67', userId: 'u-de552d67', name: 'Lin',
              email: 'lin@kata.test', gender: 'female', ageYears: 28, heightCm: 165, createdAt: 0, updatedAt: 0
            });
          }
        };
        tx.oncomplete = () => db.close();
      };
    }, STORES);
    await use(page);
  }
});

export { expect };
