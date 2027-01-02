# E2E Screen Verification — Kata

Full-screen verification gate: before any "done" claim, every screen is
exercised in a real browser (web PWA now; Tauri later) against a seeded
synthetic fixture. Modeled on the sensei setups: web Playwright as in
`relay/app/e2e` (dev server + `baseURL` + trace-on-failure), Tauri
Playwright as in `sensei/app/e2e` (socket fixture, `VITE_E2E` build
flag, anchor-click navigation — see the `tauri-playwright-testing` skill).

## Rules

- Isolated browser profile per run; seed IndexedDB from a synthetic
  export fixture (never personal data). Reset between specs.
- `workers: 1`, `retries: 0`, `trace: retain-on-failure`, expect timeout 10s.
- Navigate via UI/router (`goto`), never full-page reload mid-flow.
- Screenshots retained on failure; a load-only check is not verification —
  each screen needs its primary action performed and its outcome asserted.
- Record-existence claims ONLY from `real-supabase.spec.ts` (real local
  Supabase stack, Postgres row asserts). simAuth specs cover UI/gate
  behavior and must never be cited as persistence proof (DR-40).
- Filename-only video mode is the default test path (no folder grant);
  granted-folder playback is a manual check on Jerry's Mac.

## Screen matrix (web PWA)

| Screen | Route | Primary actions to exercise |
|--------|-------|------------------------------|
| Today | `/` | Cards for foundation + active block; open a tracked day |
| Week | `/week` | Prev/next week; today ringed; filler amber; tap day |
| Month | `/month` | Month grid states; shift month; tap day |
| Full calendar | `/calendar` | PDF-style grid; filler/rest/done markings |
| Activity (start screen) | `/activity` | Common start component: single/staged/video; 10s beep Ready; reps-only entry (sets derived), stop-correction re-paces cadence; partial video resume |
| Surya guide | within Daily 108 | Step through 12 stages; breath cues; lead-leg alternation |
| Active session | `/active`, `/active/:program` | Start/pause/resume/stop&log; overlay controls; partial → resume at saved position |
| Focus/TV | overlay | Enter from setup/session/library; timer runs; Esc exits |
| Programs | `/programs`, `/programs/:program` | List + detail; cover absent gracefully (no granted folder) |
| Library | `/library` | Category filter; entry detail; chibi tile + anim asset renders |
| Fit Test | `/fit-test` | Check-in due state; record metrics; trend visible |
| Diet | `/diet` | Today card; kept/window/flex/off-plan adherence; fasting countdown |
| History | `/history` | Session list; edit + delete updates day totals |
| Progress | `/progress` | Per-day % honest on partial days; no debt carried |
| Settings | `/settings` | Export → reset (confirmed) → import round-trip identical |
| Sign-in gate | `/` (signed out) | Gate only: no nav, no form; deep link gated; submit shows link-sent message only |
| Sync pill | all signed-in screens | Signed-in: Synced HH:MM after boot push. Signed-out cached entry: Local only — not signed in (phone + desktop widths) |

## Tauri (later, sensei pattern)

When the Tauri shell lands: `e2e-testing` Cargo feature (never in
production), `globalSetup` builds with `--features e2e-testing` +
`VITE_E2E=true`, stale socket removed, dedicated test DB, screens above
re-run through `TauriPage` fixtures. Auto-navigating screens are guarded
by the build-time `VITE_E2E` flag, never runtime IPC checks.
