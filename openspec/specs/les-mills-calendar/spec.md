# les-mills-calendar Specification

## Purpose
Les Mills Combat Ultimate Warrior Hybrid calendar (PRD R-11-2/R-11-3,
R-12-1 phased; DR-6): 60 days transcribed from the program PDF — the
PDF is source of truth over any JSON extract (earlier JSONs disagreed
in weeks 6–9; the 63-day seed fixture is superseded, fix pending).
Runs as the plan's active block over the Daily 108 foundation.

## Requirements

### Requirement: Monday-start 60-day calendar with filler
The calendar SHALL start Week 1 on Monday 2027-01-04 so rest falls on
Sunday, preceded by filler Fri 2027-01-01 COMBAT 30, Sat 2027-01-02
COMBAT 45, Sun 2027-01-03 Rest. Weeks 1–8 are 7 days; week 9 is
Mon–Thu ending 2027-03-04.

#### Scenario: Week 1
- **WHEN** viewing Week 1
- **THEN** Mon COMBAT 30, Tue HIIT Power + Inner Warrior, Wed COMBAT 30
  + Core Attack, Thu HIIT Plyo + Inner Warrior, Fri COMBAT 45,
  Sat Warrior 2 Lower, Sun Rest

### Requirement: Tracks split and mapped to local files
"&" entries SHALL split into separately trackable tracks in sequence,
each mapped to its exact filename in `~/Fitness/Les Mills Combat`
(e.g. COMBAT 30 → `03 Combat 30 - Kick Start.mp4`, Core Attack →
`11 Core Attack.mp4`). Two-track days SHALL show per-track done state
and "n of 2 done"; a day is done only when all tracks are logged.

#### Scenario: Two-workout day
- **WHEN** track 1 of Tue 2027-01-05 is stopped and logged
- **THEN** the day shows 1 of 2 done and track 2 remains startable

### Requirement: Calendar views
The system SHALL provide This Week (large Mon–Sun day cards, prev/next
week navigation) and Full Calendar (PDF-style week rows × Mon–Sun)
views, plus Month. Today SHALL be highlighted, filler days amber,
rest muted, done marked. Tapping a day shows its tracks overlaid on
the foundation slots. Program cover image SHALL load at runtime from
the granted folder and never be committed.

#### Scenario: Filler week
- **WHEN** viewing the week containing 2027-01-01
- **THEN** Fri/Sat/Sun show amber FILLER styling and Fri is ringed today
