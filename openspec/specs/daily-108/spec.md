# daily-108 Specification

## Purpose
Daily target routine (PRD R-11-4/R-11-5/R-11-6, R-12-3/R-12-6; DR-4,
DR-17, DR-19): six exercises, 108 reps each per day, running as the
plan foundation under any block. Tracked as individual sessions spread
across the day; days close at % reached with no debt.

## Requirements

### Requirement: Exercise cards
The system SHALL show Surya Namaskar, Push-ups, Squats, Lunges,
Pull-ups, and Abs as cards with variant, mode, basis, progress
x/108 (648/day total). Lunges count per leg; Surya counts full rounds.
Tiles SHALL be chibi art only (DR-19) with the variant's animation
asset where one exists.

### Requirement: Two tracking modes per exercise
Each exercise SHALL support Planned sets×reps (tick sets off) and
Open/capacity (start → remaining count → stop → enter total, optional
tap-per-rep). Mode SHALL be remembered per exercise across days.

#### Scenario: Capacity test
- **WHEN** pull-ups are tracked in Open mode and stopped at 6
- **THEN** 6 reps log and the basis becomes sets of 6

### Requirement: Variants, grading, and basis carry over
Variants SHALL be graded by `difficulty_rank` with a chibi animation
asset ref (DR-17): pull-ups assisted band → assisted machine → strict
→ weighted; abs crunches / hanging leg raises / standing leg raises;
push-ups incline/knee/standard/weighted; squats bodyweight/goblet/
barbell; lunges bodyweight per leg/dumbbell/walking; surya
full/modified. Variant/support/load SHALL persist per exercise until
changed; each session SHALL snapshot the variant used; rank history
from snapshots grades improvement. Stop-time correction (total reps,
plus set count in Open mode) SHALL update the basis (default sets×reps)
for the next session.

#### Scenario: Correction sets basis
- **WHEN** a planned 3×12 session is corrected to 32 reps in 3 sets
- **THEN** the next session prefills from the corrected basis

### Requirement: Switch freely, partial is honest
Logging a session SHALL return to the cards so exercises can be
switched freely. Remaining count and sets-left estimates SHALL update
from actuals. Incomplete days close at % reached, no debt. The Surya
card SHALL open the 12-stage guide (see surya-guide spec).
