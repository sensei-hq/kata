import { defineConfig, devices } from '@playwright/test';

// Web E2E per the relay pattern: dev server on a strict port, fresh
// browser profile per test (seeds IndexedDB from app defaults — no
// personal data ever), trace retained on failure. No globalSetup:
// isolation comes from Playwright's per-test contexts.
export default defineConfig({
  testDir: './e2e/tests',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: 'http://127.0.0.1:5173',
    trace: 'retain-on-failure'
  },
  webServer: {
    command: 'bun run dev -- --port 5173 --strictPort --host 127.0.0.1',
    cwd: '.',
    // E2E always runs fully local: never the hosted Supabase/assets
    // from apps/web/.env (process env beats .env files in Vite).
    env: { VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '', VITE_ASSET_BASE_URL: '' },
    url: 'http://127.0.0.1:5173/',
    reuseExistingServer: true,
    timeout: 120_000
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }]
});
