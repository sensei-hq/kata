# fit-test Specification

## Purpose
Periodic fitness assessment (PRD R-12-10): scheduled check-ins with
scale metrics and tape measurements; Fit Score is derived, never stored.

## Requirements

### Requirement: Metric set, scale/tape split
Metrics SHALL split by category: smart-scale (weight, body fat %,
muscle mass, water %, visceral fat, subcutaneous fat %, BMI, BMR —
manual entry; fat mass and lean mass SHALL be computed readouts,
never stored) and tape (measurements). Resting heart rate and
per-exercise recovery heart rate SHALL be metrics too. Each metric
SHALL carry unit, direction
(lower|neutral|higher), step, optional bounds, and instructions.

### Requirement: Due-date scheduling
Check-ins SHALL be scheduled by weekday (default settings per user);
the due info SHALL show most-recent and next due dates, and an overdue
check-in SHALL surface on Today until recorded or dismissed.

#### Scenario: Weekly check-in due
- **WHEN** today is the scheduled weekday and no check-in exists this week
- **THEN** Fit Test shows due with today's date

### Requirement: Stage flow, levels, and progressive save
The flow SHALL run Measure (Scale step, then tape sites) →
Resting HR → each exercise followed by a Rest gate (recovery HR
against the resting target) → Review. Exercises SHALL use 0-based
level ladders (`difficulty_rank`, DR-37) selected visually — never
free-text variants. Timed tests SHALL run a 10s beep Ready countdown
before the clock starts (DR-41). Every entry SHALL save locally at
once; the final Save SHALL attempt remote sync and report honestly
(Saved and synced / sync failed / local-only pill state).

#### Scenario: Rest before the next exercise
- **WHEN** an exercise finishes
- **THEN** the Rest gate shows the resting-HR target and records
  recovery HR without blocking continuation

### Requirement: Derived score and trends
Fit Score SHALL be derived from recorded metrics at read time (no
stored score column). History SHALL show dated check-ins in order;
trends SHALL read from check-ins, not from session logs.
