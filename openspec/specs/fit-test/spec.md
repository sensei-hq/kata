# fit-test Specification

## Purpose
Periodic fitness assessment (PRD R-12-10): scheduled check-ins with
scale metrics and tape measurements; Fit Score is derived, never stored.

## Requirements

### Requirement: Metric set, scale/tape split
Metrics SHALL split by category: smart-scale (weight, body fat %,
muscle mass, water %, visceral fat, BMI, BMR — manual entry) and tape
(measurements). Each metric SHALL carry unit, direction
(lower|neutral|higher), step, optional bounds, and instructions.

### Requirement: Due-date scheduling
Check-ins SHALL be scheduled by weekday (default settings per user);
the due info SHALL show most-recent and next due dates, and an overdue
check-in SHALL surface on Today until recorded or dismissed.

#### Scenario: Weekly check-in due
- **WHEN** today is the scheduled weekday and no check-in exists this week
- **THEN** Fit Test shows due with today's date

### Requirement: Derived score and trends
Fit Score SHALL be derived from recorded metrics at read time (no
stored score column). History SHALL show dated check-ins in order;
trends SHALL read from check-ins, not from session logs.
