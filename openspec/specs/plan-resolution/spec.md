# plan-resolution Specification

## Purpose
Unified plan model (PRD R-12-1…R-12-4a; DR-3, DR-4, DR-5, DR-7, DR-14,
DR-15): calendars repeat by rule, a plan is a foundation overlay plus
queued blocks, and any date resolves to N ordered day slots.

## Requirements

### Requirement: Repetition rule + template
A calendar SHALL carry `repetition` (same_daily | weekly_template |
phased | fixed), `duration_days`, `is_ongoing`, `starts_on_weekday`.
One resolution function SHALL map (calendar, start, date) → day slots;
entries stay storage, projected queue dates are derived, never stored.

#### Scenario: Ongoing daily foundation
- **WHEN** Daily 108 (same_daily, ongoing) resolves any future date
- **THEN** it yields the six exercise slots at target 108 each

### Requirement: Per-day N slots with overrides
A day SHALL resolve to N ordered slots (no fixed cap of six), each
targeting one workout, routine, or exercise (all-null = rest), with
per-slot target overrides (sets/reps/duration/rest) and filler/optional
flags. Mixed video+exercise days SHALL be allowed (Les Mills filler +
Daily 108 on 2027-01-01).

### Requirement: Foundation + queue, actual-date advance
A plan SHALL have ≥1 foundation block and ≤1 active block; blocks carry
role (foundation|block), status (active|queued|completed), and actual
start/completed dates. Advancing SHALL start the next block on the
actual advance date (DR-14): projected dates never auto-activate a
block, and advance preserves history.

#### Scenario: Finish early
- **WHEN** the active block is completed 3 days early and advanced
- **THEN** the next queued block starts today, not on its projected date

### Requirement: Queue eligibility and start-now filler
Only existing programs (catalog or user-created) SHALL be queueable;
an empty-shell program (zero workouts/routines) is queueable and
advancing into it prompts to add content first (DR-15). When a program
recommends a future start weekday, adoption SHALL offer lighter filler
days until then (default), shifting day 1 to today, or waiting (DR-7);
filler logs count toward adherence, not program %.

#### Scenario: Monday-start program adopted on Friday
- **WHEN** Les Mills is adopted on Fri 2027-01-01 with filler accepted
- **THEN** Fri/Sat are filler workouts, Sun is rest, Week 1 starts Mon 2027-01-04
