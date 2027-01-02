# web-pwa-tracking Specification

## Purpose
Route A slice (PRD ch. 11 R-11-1/R-11-7/R-11-8/R-11-9, R-12-7/R-12-14):
installable, offline, local-first PWA for daily session tracking.
IndexedDB behind a storage adapter, Supabase sync with magic-link
accounts (DR-40); JSON export/import is the device-transfer path.
Service worker `kata-v21`+.

## Requirements

### Requirement: Active calendars on Today
The system SHALL show active calendars as clickable cards on the Today
screen, with cover image when available and today's progress. Today
SHALL resolve foundation + active block into one slot list
(see plan-resolution spec); Week and Month views SHALL render the same
resolution. Today SHALL show planned activity cards only — no
greeting blocks, program strips, or progress bars; each card footer
carries progress x/n (minutes for video). On the weekly check-in
weekday the Fit Test card SHALL be first, and the only card until a
baseline exists. Today's items SHALL be actionable immediately
(start-now), filler days included — never gated on a future date.

#### Scenario: Check-in day, no baseline yet
- **WHEN** today is the scheduled check-in weekday and no baseline exists
- **THEN** Today shows only the Fit Test card

#### Scenario: First open before start date
- **WHEN** the app opens before 2027-01-01
- **THEN** Today shows Fri 2027-01-01 (filler COMBAT 30 + Daily 108)

### Requirement: Local-first storage and portability
The system SHALL store all data in IndexedDB, work fully offline after
first load, and support JSON export/import and confirmed reset.
Every record carries `id` (UUID), `userId` (canonical email-hash id
once signed in; local sentinel only before first sign-in),
`createdAt`, `updatedAt`. Identity resolves by email against prod;
the device profile is a cache, never a separate identity (DR-40).
Exported JSON SHALL preserve
deterministic ids for katad import (R-12-14). File handles are
device-local and SHALL NOT be exported.

#### Scenario: Export, reset, import
- **WHEN** the user exports, resets, and imports the JSON
- **THEN** sessions, exercise state, and weights are restored identically

### Requirement: Session timestamps and fidelity
Every session SHALL record local day, start/stop timestamps, pause
intervals, timezone, mode, variant snapshot, planned-vs-actual values,
video position/duration, completion %, and calendar-entry/block links
(R-12-7), enabling later Apple Health merging by timestamp overlap.
Kata data is source of truth; health data attaches, never overwrites.

#### Scenario: Paused session
- **WHEN** a session is paused and resumed
- **THEN** the pause interval is stored and excluded from active time

### Requirement: Progress and body metrics
The system SHALL show per-day Daily 108 completion, Les Mills track
completion, session history (editable and deletable: day, start/end,
status, reps/level/mode (reps only are entered; sets derive) or
video position/content-end, notes;
totals and calendar update on save), and manual weight entry
until Health sync exists. Partial days SHALL close at the % reached
with no debt carried forward.

#### Scenario: Partial day
- **WHEN** a day ends at 45% of target
- **THEN** history shows 45% and the next day starts at full target

### Requirement: Auth gate and sync visibility
While unauthenticated the app SHALL show the sign-in gate only — no
navigation chrome, no setup form — including on deep links. The gate
SHALL offer magic-link sign-in only. Every authenticated screen
SHALL show a persistent sync pill: "Local only — not signed in"
whenever no live session exists (cached-profile entry included),
else Synced HH:MM / Syncing / Sync failed. Saves SHALL persist
locally first, then attempt remote sync with retries and report.

#### Scenario: Signed-out cached entry
- **WHEN** the profile is cached but the session expired
- **THEN** the app opens on Today with the "Local only" pill
- **AND** no push is attempted until magic-link sign-in completes
