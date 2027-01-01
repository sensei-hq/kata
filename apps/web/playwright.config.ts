import { defineConfig, devices } from '@playwright/test';
import { readFileSync } from 'node:fs';

function envVal(name: string): string {
  try {
    for (const line of readFileSync(new URL('.env', import.meta.url), 'utf8').split('\n')) {
      if (line.startsWith(name + '=')) return line.slice(name.length + 1).trim().replace(/^"|"$/g, '');
    }
  } catch {}
  return '';
}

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
    // Supabase env passes through from apps/web/.env so sync specs can
    // exercise the real client shape — every hosted call in those specs
    // is intercepted (page.route), never reaching the real project.
    // Asset base stays blank: e2e always uses local chibi assets.
    env: {
      VITE_SUPABASE_URL: envVal('VITE_SUPABASE_URL'),
      VITE_SUPABASE_ANON_KEY: envVal('VITE_SUPABASE_ANON_KEY'),
      VITE_ASSET_BASE_URL: ''
    },
    url: 'http://127.0.0.1:5173/',
    reuseExistingServer: true,
    timeout: 120_000
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }]
});
