# avatar Specification

## Purpose
My Chibi avatar (PRD R-12-9): lin/shao chibi base with earned stages
and dated snapshots. Selfie input stays device-local; no server column
exists for it.

## Requirements

### Requirement: Bases and stages
Bases SHALL be lin | shao chibi (photo base is a device-local setting,
never synced or exported as media). Stages SHALL clamp to the defined
stage list; stage progress SHALL derive from active days.

#### Scenario: Stage suggestion
- **WHEN** active-day count crosses a stage threshold
- **THEN** the suggested stage advances and progress shows the remainder

### Requirement: Settings and snapshots
Avatar settings (base, stage override) SHALL persist locally. Dated
snapshots SHALL record stage at a point in time for progress views;
streak and active-day counts SHALL derive from session days, not from
stored counters that can drift.

### Requirement: Mascot presence
The chibi SHALL appear across Today/setup surfaces via tiles and
speech state (rest | not-started | in-progress | all-done) derived
from the day's completion — encouragement only, never penalty framing.
