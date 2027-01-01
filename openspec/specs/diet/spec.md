# diet Specification

## Purpose
OMAD diet tracking (PRD R-12-11; DR-13): meal templates with rotation
and eating window, adherence kept/window/flex/off-plan. Flex is
planned, never penalized — too much restriction triggers crashes.

## Requirements

### Requirement: Meal templates and rotation
Templates SHALL carry cuisine, source (Gravity Transformation plans,
home/Indian cooking, user-curated high-protein saves, cheat meals),
base protein per serving, and variations. A daily template SHALL be
selected by rotation over the eating-window settings; the highest-
value pending import is `Gravity Shred.xlsx` (R-12-13).

#### Scenario: Today template
- **WHEN** the Diet tab opens
- **THEN** today's rotated template shows with protein goal adjusted
  by serving count

### Requirement: Adherence incl. flex
Adherence SHALL be one of kept | window | flex | off-plan (PG enum;
SQLite CHECK, DR-1). `flex` (e.g. the Feast/flex template: social
meals, celebrations) SHALL count as planned adherence, shown without
penalty framing (DR-13). Trigger: logging the Feast template meal
records flex automatically; flex is also tappable manually on any day.
Stats: flex counts on-track and is shown as its own count.

### Requirement: Eating window and fasting status
Settings SHALL carry the eating window and protein target basis
(per kg body weight or fixed grams). Fasting status SHALL show
countdown to window open/close from device-local time.

### Requirement: Local-only media
Meal photos SHALL be device-local only; no server column exists for
them (R-12-11). Water tracking is skipped until asked (DR-8).
