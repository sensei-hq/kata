# library Specification

## Purpose
Exercise library (PRD R-12-12; DR-10 user-plane first, DR-17 variant
grading, DR-19 chibi-only tiles): 64 seeded entries across push, pull,
kickboxing, yoga, taichi, and breathing, each with cues, common
mistakes, progression/regression, and caution notes.

## Requirements

### Requirement: Seeded library entries
Each entry SHALL carry category, difficulty (beginner|intermediate|
advanced), type (strength|mobility|balance|breathing|meditation),
cues, mistakes, progression/regression, caution, slug, and animation
asset ref. User-plane rows SHALL exist before any catalog promotion
(DR-10); catalog-plane is deferred (PRD 12.4). Anim assets arrive via
scheduled Muse batches and install as they land (DR-20); until then
the static chibi tile shows as placeholder.

#### Scenario: Browse by category
- **WHEN** the pull category is selected
- **THEN** pull entries render with chibi tiles and difficulty labels

### Requirement: Variants link exercises
The six Daily 108 exercises SHALL link to their library variants
(e.g. pull-ups → pull-strict) so setup/session headers can show the
variant's animation (`LIB_VARIANT_ANIMS`). Anim assets are installed
files (`anim-abs-knee.webp`, `anim-abs-horse.webp`, `anim-pullup.webp`,
…); until an asset lands the static chibi tile is the placeholder
(DR-20), never an emoji or photo.

#### Scenario: Variant animation
- **WHEN** knee strikes are selected in Daily 108 setup
- **THEN** the header plays `/chibi/anim-abs-knee.webp` once installed

### Requirement: Entry opens in Focus
A library entry SHALL open in the Focus/TV stage (see focus-tv spec)
with its animation and a practice timer, without starting a logged
session.
