# web-pwa-tracking Specification

## Purpose
Route A slice (PRD ch. 11 R-11-1/R-11-7/R-11-8/R-11-9, R-12-7/R-12-14):
installable, offline, local-first PWA for daily session tracking.
IndexedDB behind a storage adapter; JSON export/import is the
migration path into katad/SQLite. Service worker `kata-v21`+.

## Requirements

### Requirement: Active calendars on Today
The system SHALL show active calendars as clickable cards on the Today
screen, with cover image when available and today's progress. Today
SHALL resolve foundation + active block into one slot list
(see plan-resolution spec); Week and Month views SHALL render the same
resolution.

#### Scenario: First open before start date
- **WHEN** the app opens before 2027-01-01
- **THEN** Today shows Fri 2027-01-01 (filler COMBAT 30 + Daily 108)

### Requirement: Local-first storage and portability
The system SHALL store all data in IndexedDB, work fully offline after
first load, and support JSON export/import and confirmed reset.
Every record carries `id` (UUID), `userId` (local sentinel
`local-jerry`), `createdAt`, `updatedAt`. Exported JSON SHALL preserve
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
status, reps/sets/variant/mode or video position/content-end, notes;
totals and calendar update on save), and manual weight entry
until Health sync exists. Partial days SHALL close at the % reached
with no debt carried forward.

#### Scenario: Partial day
- **WHEN** a day ends at 45% of target
- **THEN** history shows 45% and the next day starts at full target
