# focus-tv Specification

## Purpose
Focus/TV mode (PRD R-12-15): fullscreen stage with chibi animation and
a giant timer over setup, an active session, or a library entry —
built for exercising while watching the screen from a distance.

## Requirements

### Requirement: Sources
Focus SHALL be enterable from three sources — setup (exercise picker),
session (active workout), library (entry detail) — and SHALL render
the source's animation asset with minimal chrome.

#### Scenario: Library focus
- **WHEN** Focus is opened from a library entry
- **THEN** its animation fills the stage with timer controls only

### Requirement: Practice timer
The practice timer SHALL support presets (including untimed), pause/
resume through the one-toggle rule, reset, and completion at preset
end. Elapsed/remaining/progress SHALL derive from timestamps so the
clock survives backgrounding.

#### Scenario: Timer completes
- **WHEN** a 60s preset elapses while running
- **THEN** the practice marks complete and offers reset/again

### Requirement: Exit
Esc, fullscreen-exit, or the close control SHALL leave Focus mode and
return to the source surface with its state intact. Exiting Focus
SHALL NOT log or discard a session.
