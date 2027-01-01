# @kata/web — Route A MVP (PWA slice)

Personal-first, local-first fitness tracking PWA. This is the bare-minimum
slice of kata: track daily against one active plan — a foundation plus
rotating blocks (by default Daily 108 foundation + Les Mills Combat
60-day block), starting 2027-01-01. It lives at `apps/web` in the kata repo (Bun workspace member
`@kata/web`).

## What's in it

- **One active plan + Programs** — a **Plan** is your single active
  combination of **Programs** (calendars or daily-target routines; model
  in `src/lib/plan.ts`, persisted in IndexedDB `programs`/`plans` stores,
  included in JSON export/import; older exports seed defaults on import).
  Default plan **My Plan** = **Daily 108 as foundation** (always-on, no
  end date) + **Les Mills Combat Hybrid as the current 60-day block**
  (2027-01-04 → 2027-03-04; Jan 1–3 are filler), with **21 Day Fix
  Extreme (21d)** and **P90X3 Deluxe (90d)** queued behind it as
  placeholders. Each entry has a role (`foundation` | `block`); blocks
  carry `durationDays`, `startDate`, computed inclusive end date and
  status (`active` | `queued` | `completed`). Queued blocks chain
  projected start/end dates from the current block's end. Builder:
  set role, edit block duration/start, reorder the queue, timeline
  visualization (continuous foundation bar + proportional block
  segments with dates), and **Complete block & advance** (confirmed,
  never automatic; completed block stays as history, next queued block
  becomes current starting today, no logged data lost).
  `/active` is the plan overview (combined today, one card per included
  program), `/active/[program]` opens a program in the plan,
  `/programs` is the catalog + mix-and-match plan builder (include/remove
  — at least one foundation required — reorder ↑/↓, rename the plan,
  combined daily load summary like "COMBAT 30 + 648 Daily 108 reps"), and
  `/programs/[program]` is detail/preview with add/remove and
  open-in-active. Program URLs accept slug or deterministic UUID
  (`/active/daily-108` ≡ `/active/<uuid>`); unknown programs show a
  friendly not-found. Today and `/active` show **included programs
  only** (foundation + current block; `/active` also shows **Up next**)
  — removing one hides it there but keeps its logged data.
  Catalog placeholders (21 Day Fix Extreme, P90X3 Deluxe, Darebee, Yoga
  Flow, Tai Chi & Qigong) are labelled **coming soon / needs import**:
  they can be queued as placeholder blocks with durations, but cannot
  be tracked until imported.
- **Routes + desktop layout** — real SvelteKit routes, deep-linkable with
  working back/forward: `/` Today, `/week`, `/month`, `/active`,
  `/active/[program]`, `/programs`, `/programs/[program]`, `/library`, `/progress`,
  `/fit-test`, `/diet`, `/history`, `/settings` (mapping in
  `src/lib/routes.ts`; nav: Today, Active, Programs, Library, Diet,
  Progress, History, Settings — Fit Test is reached from Progress and
  the Today due-reminder). Legacy
  `/calendar` and `/daily-108` redirect (replace) to
  `/active/les-mills-combat-hybrid` and `/active/daily-108`. App state lives in the root layout
  (`src/lib/components/App.svelte`) so an active session survives route
  navigation; a persistent session bar returns to it from anywhere.
  Setup/session/correction/edit are overlays on the current route.
  Desktop (≥960 px) uses a left-rail nav and a 1400 px content width:
  Today and Progress become multi-column card grids, Library tiles widen
  with a right-hand detail panel, calendar cells grow, History rows go
  table-like. Mobile keeps the bottom nav (now links) and single column.

- **Today / This Week / This Month** — one plan, three zoom levels
  (prominent Today|Week|Month segmented control on Today, Week, Month
  and Active; no extra bottom-nav items). Pure logic in
  `src/lib/planviews.ts` (`summarizeDay`/`weekDates`/`monthGrid`/
  `summarizeMonth`, unit-tested): a day = foundation exercises +
  current-block track(s), overall % item-weighted (each exercise's
  capped fraction + each track 1 done / 0.5 partial; rest days are
  foundation-only). **Today (`/`)** keeps the hero/My Chibi chip and
  shows one unified checklist (`src/lib/components/DayDetail.svelte`,
  shared by all three views): the six Daily 108 exercises with
  variant/mode, reps/target and bars (tap → setup/session) plus the
  Les Mills track(s) with Start/Resume/Restart/Mark complete, overall
  day ring + bar, and the day's sessions. **Week (`/week`)** is
  Mon–Sun cards — block track title(s) + status, foundation ring +
  x/648 + bar, today ringed, filler gold, rest muted, partial amber —
  snap-scrolling horizontally on phone, a 7-column grid on
  desktop/TV; prev/next/this-week nav. **Month (`/month`)** is a
  Mon–Sun calendar grid with a foundation+block summary header
  (adherence % over elapsed days only, foundation avg/reps, block
  days/tracks done), prev/next/this-month nav and a legend. Phone
  cells show only date + tiny foundation ring (fill = % of 648) +
  block glyph (▶ scheduled, ✓ done, ◐ partial, · rest, gold filler),
  today ringed; desktop/TV cells grow the block track name
  (truncated), foundation bar and reps/%. Tapping any week/month day
  selects it and shows the same DayDetail checklist below, so
  start/resume/log work for that day; finishing or discarding a
  session returns to the view you started from (Today/Week/Month or
  the program page), same selected day.
  Mascots **Lin** (calm indigo) & **Shao** (peppy orange) in small,
  contextual spots: Shao waves beside the greeting with a deterministic
  speech line (not started / in progress by % tier / all done; Lin
  meditates on rest days, both celebrate a full 648 + completed tracks).
  Pose cutouts map to states/exercises — Lin kick (Les Mills), Lin stretch
  (Surya Namaskar / Inner Warrior), Lin thumbs-up (completed track/day),
  Shao push-up / pull-up (those exercises, card + setup + session), Shao
  tired (partial-track resume encouragement), Shao cheer (celebration).
  Mascots also appear in empty Progress/History states and the Settings
  footer. The header brand pairs the **animated duo logo**
  (`static/chibi/duo-kick-anim.webp`, Lin & Shao rising from standing,
  arms by their sides, into a synchronized high kick) at ~42 px beside
  the kata wordmark: it plays once on load and replays on hover/tap of
  the brand; under `prefers-reduced-motion` the static duo logo
  (`static/chibi/duo-logo.webp`) shows instead and the animation is
  never downloaded. The ~480 KB animation is runtime-cached by the
  service worker after first play, not precached. The static duo badge
  is the favicon / apple-touch-icon and
  the PWA manifest icons (`static/icons/icon-192.png`, `icon-512.png`).
  Images are optimized WebP in `static/chibi/` (~25–133 KB),
  lazy-loaded except the Today hero, gentle bob animation (off under
  `prefers-reduced-motion`), meaningful alt text with decorative duplicates
  `aria-hidden`, and precached by the service worker for offline use.
  Each Daily 108 exercise also has a **looping animation**
  (`static/chibi/anim-{surya,pushup,squat,lunge,pullup,abs}.webp`,
  transparent WebP, ~200–300 KB): cards show the static chibi pose and
  swap to the loop on hover/focus, setup and active-session headers loop
  it at ~84 px; under `prefers-reduced-motion` only the static chibi pose
  shows and loops are never downloaded. Loops are lazy-loaded and
  runtime-cached by the service worker, not precached.
- **Les Mills Combat — Ultimate Warrior Hybrid** (60 days, transcribed from
  the PDF; the supplied JSONs disagreed with it in weeks 6–9). Filler
  Fri 2027-01-01 COMBAT 30, Sat COMBAT 45, Sun rest, **Week 1 starts
  Mon 2027-01-04** so rest falls on Sunday, ends Thu 2027-03-04.
  `&` entries split into separately trackable tracks
  (e.g. COMBAT 30 + Core Attack), each mapped to its local video filename
  in `~/Fitness/Les Mills Combat`. Calendar views: **This Week** (large Mon–Sun day cards) and **Full
  Calendar** (PDF-style week rows × Mon–Sun columns), toggled; today
  highlighted, done marked, rest muted, **filler days amber**, tap a day
  for its tracks. Tap a track → session with the **video playing inside the PWA**
  (see below), pause-tagging → Stop & log. Stopping early does **not** mark
  done: a session is **completed** only at the workout's content end
  (learned per video, see below) or ≥95% of duration; otherwise it saves as
  **◐ partial** with % watched and a **Resume** button (same session, video
  seeks back, timer continues), plus Restart / Mark complete. Partial days
  show ◐ in week/full calendar; "n of 2 done" counts completed only.
- **Daily 108** — 6 exercises × 108/day (648 total): Surya Namaskar,
  Push-ups, Squats, Lunges, Pull-ups, Abs. Abs is a martial-arts options
  menu — Knee strikes (hiza-geri), Side leg raises (yoko-geri prep),
  V-ups, Flutter kicks, Horse stance (kiba-dachi; rep-based, double
  punch = 1 rep), plus Crunches / Hanging leg raises / Standing leg
  raises — shown as animated tiles (hover/focus previews the loop,
  selected tile loops; setup/session headers loop the chosen move to
  mirror; all count toward the same 108, variant remembered and
  snapshotted per session). Abs loops live in
  `static/chibi/anim-abs{,-knee,-sideleg,-vup,-flutter,-horse}.webp`;
  a missing loop file (knee strikes pending generation) falls back to a
  static chibi tile, so dropping the file in enables it with no code
  change. Reduced-motion shows static tiles only. Each exercise is a card; tap → setup → session.
  Two modes per exercise, remembered: **Planned sets** (sets×reps prefilled
  from your basis, tick sets off) and **Open / capacity** (giant remaining
  count, optional tap-per-rep, stop and enter how many + in how many sets).
  Stop always shows a correction sheet; the correction becomes the new
  basis. Variant, mode and basis carry over to the next day. Partial days
  close at the % reached — no debt.
- **Chibi-only tiles** — exercise, Abs-variant, Library, Today-checklist
  and program-cover tiles are always Lin/Shao art (`src/lib/tiles.ts`
  maps each to the nearest existing pose, tinted by category); a
  missing/failed loop or reduced motion shows the static chibi, never
  emoji (small UI glyphs like ▶ ✓ ◐ ☾ in buttons/legends aside).
  **Surya Namaskar** setup, Focus mode and its Library detail carry a
  **12-stage guide** (`src/lib/surya.ts` + `SuryaGuide.svelte`):
  numbered stages with Sanskrit + English + breath cue, stage strip
  1–12, prev/next, auto-advance pace in Focus, round + alternating
  lead-leg tracking, and a link to Jerry's reference video. The current
  chibi loop is only a short preview (a couple of poses) — the guide,
  not the loop, carries the full round until the 12-stage animation
  lands.
- **Library** — tagged Exercise Library (`src/lib/library.ts`, 64 entries):
  Push (16 push-up variants incl. handstand/one-arm), Pull (10 incl. dead
  hang, band-assisted, muscle-up, one-arm), Kickboxing/Martial (10),
  Yoga (10), Tai Chi/Qigong (8), Breathing/Meditation (10 incl. box,
  4-7-8, alternate nostril, ujjayi, bhastrika/kapalabhati with cautions,
  Sudarshan Kriya overview — learn from a certified teacher — and
  microcosmic-orbit qi-circulation visualization framed as
  attention/breath practice). Search + category/difficulty/equipment/type
  filters; each entry tagged with difficulty, equipment, muscles, type,
  cues, common mistakes, progression/regression. Tiles preview the
  Lin/Shao loop on hover/focus, tap opens a detail modal with a large
  loop; animation files are `static/chibi/anim-lib-<slug>.webp`
  (generated in scheduled batches, static chibi fallback until a file lands;
  standard push-up, strict pull-up, knee strikes, horse stance and Surya
  reuse existing loops). Push/pull/abs-linked entries have **Use as
  Daily 108 variant**, and Push-ups/Pull-ups variant lists now include
  the library variants. Loops lazy/runtime-cached, never precached;
  reduced-motion shows the static chibi.
- **Focus / TV mode** — fullscreen stage for tracking in front of a TV
  (equally usable on laptop/phone): large looping Lin/Shao animation,
  exercise + variant, giant timer, reps/remaining and progress bar.
  Entry: **📺 TV / Focus** in Daily 108 setup (preview, press Start
  there; ←/→ switches exercise) and in an active Daily 108 session, plus
  **📺 Practice in Focus mode** in the Library detail modal. Play/pause
  (big button or Space/k) drives animation and timer together — Daily
  108 reuses the session pause logic so pause intervals tag exactly
  once; pausing swaps the animated WebP to the static poster pose where
  one exists, else dims it under a Paused badge. Controls: Stop & log /
  Discard / Exit, +/− reps (open-mode counter, planned current-set
  adjust, set tick chips), prev/next (Library queue + Daily 108 setup
  queue; locked during an active session), fullscreen toggle.
  Keyboard/remote: Space/k play-pause, ←/→ prev/next, +/− reps, f
  fullscreen, Esc exits the stage without discarding. Controls auto-hide
  ~3s into play and return on tap/move/pause; wake lock held while the
  stage is open; reduced-motion shows the static chibi pose with the
  timer still working. Library practice is a count-up timer or countdown
  presets (30s/60s/2min/5min) with a visual flash + gentle beep on
  completion, rep counter, and **Log as Daily 108 variant** when linked;
  practice itself is not logged. Fullscreen uses `requestFullscreen`
  with a fixed-overlay fallback where denied/unsupported.
- **Progress** — **My Chibi** avatar progression first: pick Lin, Shao,
  or **My photo** as your base and slide through five stages
  (1 Starting out → 2 Finding rhythm → 3 Building strength →
  4 Lean & athletic → 5 Warrior form; art in
  `static/chibi/avatar-{lin,shao}-{1..5}.webp`, precached, crossfade +
  gentle bob, celebration bounce on stage-up, reduced-motion static).
  A small My Chibi chip on Today links here. With **My photo**, the
  selfie is stored **only in this device's IndexedDB** (`avatarPhoto`
  store) as a private reference — never uploaded, never in the JSON
  export, never in share cards; AI chibi conversion is a future service,
  so for now you pick the closest stage manually and Lin/Shao art stands
  in. Set start + goal weight to auto-suggest a stage by interpolation
  from your latest weight entry (optional auto-apply on weight log;
  moving the slider is a manual override that always wins until you tap
  "Use suggested stage"). **Snapshot** saves a dated stage + weight +
  note to a mini-avatar timeline (deletable). **Share card** renders a
  PNG via canvas (chibi, stage name, active days / streak / weight
  change, kata branding + duo logo) and shares via `navigator.share`
  with download fallback — no photo included. Then: Daily 108 heatmap
  (showing up counts), Les Mills track completion, manual weight entry,
  session history with **edit** (day, start/end, status,
  reps/sets/variant/mode or video position + learned content end,
  notes) and delete (confirmed).
- **Settings** — JSON export / import / reset.

Every session records day, start/stop timestamps, pause intervals and
timezone, so Apple Health workouts (watch HR, Renpho weight) can be matched
by timestamp window later. A PWA cannot read HealthKit — that arrives with
the native companion.

## Run it

From the kata repo root (Bun workspace):

```bash
bun install
bun --filter @kata/web dev       # dev server
bun --filter @kata/web build     # static build -> apps/web/build
bun --filter @kata/web preview   # serve the build locally
bun --filter @kata/web test      # vitest unit tests
bun --filter @kata/web check     # svelte-check (zero-errors policy)
```

Or inside `apps/web`: `bun install && bun run dev` etc.

## Install as a PWA

- **Mac:** `bun run preview`, open `http://localhost:4173` — localhost is a
  secure context, so install/offline works.
- **iPhone/TV:** iOS requires HTTPS for install + service worker; plain LAN
  `http://192.168.x.x` will not install. Serve the build from the Mac and
  expose it over Tailscale (`tailscale serve`) for a real HTTPS name, then
  Add to Home Screen. Videos stay local either way — no cloud video.

- **Day state color language** — one consistent background/glyph
  vocabulary (`src/lib/daystate.ts`) across Today checklist, Week cards,
  Month cells, the Les Mills calendar and History rows: **done** sage
  fill ✓, **partial** amber gradient ◐ (a past partial stays partial),
  **rest** mist/sage muted ☾, **missed** soft rose ○ (kind, not
  alarming — the day slipped by; a past rest day with zero foundation
  is missed + rest), **scheduled** neutral ▶, **future** faint ·,
  **filler** gold ◆, **today** terracotta ring ◎. Never color-only:
  glyphs + labels + legend everywhere, light and dark tokens.
- **Weekly Fit Test** (`/fit-test`, logic in `src/lib/fittest.ts`) — a
  standard ~15-minute guided check-in: smart-scale body composition
  (weight, body fat %, muscle mass, visceral fat, water % — manual
  entry), tape measurements (waist/chest/arm/thigh, cm/in), and timed
  performance (push-ups/squats/crunches 1-min counters with countdown,
  plank + dead-hang count-up timers, optional burpees + 1-mile,
  sit-and-reach, resting HR), each with instructions, variant notes
  (push-up type, which arm…) and skip allowed. Dated check-ins persist
  in IndexedDB (`fitCheckIns`/`fitSettings`, export/import; no seeded
  fake data). Progress shows per-metric sparkline trends with deltas vs
  first/last and a composite **Fit Score** (50 = your first check-in;
  each scored metric's % improvement capped ±30%, averaged — simple,
  self-referential, no medical claims). Weekly cadence with a
  configurable due weekday (default Sunday), due reminder on Today +
  Progress, check-in streak. Fit-test weight also feeds the weight log,
  and the Fit Score nudges the My Chibi stage suggestion (≥65 up a
  stage, ≤35 down; manual slider still wins).
- **Diet planner — OMAD-first** (`/diet`, logic in `src/lib/diet.ts`) —
  eating-window setting (start + length) with live fasting/eating
  countdown (midnight-crossing windows handled), a simple rotation of
  3–4 meal templates with editable variations (seeded: **A** Mom's home
  cooking, **B** High-protein plate, **C** Light soup + protein,
  **D** Feast/flex), plate composition + protein target guidance
  (bodyweight × g/kg, editable override, per-template override),
  weekly rotation planner (template per weekday), Today card (window
  status, today's template, one-tap log), adherence log (OMAD kept /
  in window / off-plan, kind copy, note + optional meal photo stored
  device-locally in `dietPhoto`, never exported), and a shopping list
  generated from the week's template staples plus always-on extras.
  Hydration/electrolytes note and a not-medical-advice caution included.
  Persisted in IndexedDB (`dietSettings`/`mealTemplates`/`dietLogs`,
  export/import; older exports seed defaults).

## Data

IndexedDB (`kata` database v6: `sessions`, `exerciseState`, `weights`,
`trackSettings`, `avatarSettings`, `avatarSnapshots`, `programs`,
`plans`, `fitCheckIns`, `fitSettings`, `dietSettings`, `mealTemplates`,
`dietLogs`, plus device-local
`fileHandles`, `avatarPhoto` and `dietPhoto` which are never exported), behind
the adapter in `src/lib/db.ts`. No backend, no auth; records carry
`userId: "local-jerry"` (PRD OQ-19 sentinel) plus UUIDs and timestamps.
**Export JSON regularly** — it is both your backup and the import format
for katad/SQLite in phase 2. Import replaces local data. The export
includes avatar settings + snapshot metadata, programs/active plan,
Fit Test check-ins/settings and diet settings/templates/logs; the
selfie and meal photo blobs are
deliberately excluded and untouched by import (reset does delete them).

Note: a session's `day` is the date you were viewing when you started it
(so past days can be corrected); `startTs`/`endTs` are always real clock
timestamps for Health matching.

## Design choices in this slice

- SvelteKit + Svelte 5 + TypeScript, static adapter (prerendered SPA),
  hand-rolled manifest + service worker (offline after first load).
- Plain CSS with Zen-Sumi-inspired tokens (from `docs/mockups`): warm
  cream paper, terracotta accent, sage calm, gold filler, soft sky/mist
  tints, pastel ambient washes, bubbly 22px cards, hairlines, progress
  rings, practice-hue exercise tiles. Peppy/light/non-intrusive per
  Jerry's direction — inspiration, not a copy of the mockups.
  Instrument Serif (display + italic accent words) and Manrope (UI) via
  Fontsource, bundled locally so the PWA works offline; light/dark via
  `prefers-color-scheme` (warm dark). Bottom nav on mobile, left rail
  ≥960px. **No Rokkit/UnoCSS yet** — deliberate, to keep this slice
  dependency-light; adopt when the desktop/Tauri surface is scaffolded.
- **Video inside the PWA (option B):** on Mac/Chrome, grant the
  `~/Fitness/Les Mills Combat` folder once (File System Access
  `showDirectoryPicker`); the directory handle persists in IndexedDB and
  permission is re-requested on return visits. Track → filename → `<video>`
  via object URL. The session is an immersive stage: video fills the area,
  overlay controls (title, session-time chip, center play/pause, seek bar,
  fullscreen, Stop & log) auto-hide ~2.5s after playback starts and return
  on tap/mouse-move/touch; they stay visible while paused. Play/pause —
  center button, Space/k, or the video itself — pauses/resumes video and
  session timer together, tagging each pause interval exactly once. Video is never uploaded or
  copied. Fallbacks where folder grants don't exist (Safari/iPhone):
  pick the single video file, or filename-only timer mode.
- **Program cover** loads at runtime from the granted folder
  (`c59f8abff845d2ef3d9bf6764feec5a3.jpg`, else any poster-like image in the
  folder root) and shows on the Today card + Les Mills header. User media
  is never bundled/committed (repo rule); gradient placeholder otherwise.
  Same mechanism generalizes to other programs.
- **Learned content end:** choosing "Mark complete anyway" when stopping
  before the threshold (trainer advice/credits tail) persists that position
  as the workout's `contentEndSec` in `trackSettings` (exported in JSON),
  so future sessions of the same video classify complete from there. It can
  be adjusted or cleared in the session edit form. Timer-only sessions
  (no video) ask Completed/Partial on stop.

## Phase 2 path

1. `katad` (Rust/Axum) + SQLite on the Mac serves this PWA and the video
   files (range requests, Plex-style); JSON export imports into SQLite.
2. Sync across devices (Supabase per PRD), accounts additive — local mode
   always works.
3. Native SwiftUI companion for watch start/stop, HealthKit HR + Renpho
   weight matched by session timestamps, tvOS surface, progress photos,
   pose comparison.
