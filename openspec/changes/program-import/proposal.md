# Change: Program import (~/Fitness corpus)

## Why
Seed data is hand-built for Les Mills + Daily 108. Jerry's library
(`~/Fitness`: P90X3 Deluxe, 21 Day Fix Extreme, 90 Day System,
Darebee, Gravity Transformation, Challenge, Youtube,
Fast-Training.csv) should import into programs/calendars/exercises
instead of hand-seeding each one.

## What Changes
- Folder import (PRD R-3-1/R-3-2): scan program folder, classify
  videos/documents/covers, propose workouts + calendar from PDFs/
  images (R-3-5, local OCR first), user reviews before saving.
- Routine builder: exercises with variants/targets/modes like
  Daily 108, composable into active plans (R-4-11).
- History linking: Fast-Training.csv / legacy tracker import matched
  to library by reviewed name matching (R-3-7/R-3-12).
- Open-source workout video references for pose comparison later
  (PRD ch. 07) — references only, no hosting.

## Impact
- Affected specs: les-mills-calendar (generalizes), daily-108
  (generalizes to routines), web-pwa-tracking
- Affected code: `crates/media-scan`, `crates/kata-import`,
  `apps/web` library/routine screens
