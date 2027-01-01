# surya-guide Specification

## Purpose
Surya Namaskar 12-stage guide (PRD R-12-16, part of R-11-4 Daily 108):
step-through rounds with breath cues and alternating lead leg.
Reference video (YouTube) is linked, never embedded or committed.

## Requirements

### Requirement: Twelve stages with breath cues
Stages SHALL be, in order: 1 Pranamasana (exhale), 2 Hasta
Uttanasana (inhale), 3 Padahastasana (exhale), 4 Ashwa Sanchalanasana
(inhale, lead leg), 5 Dandasana plank (hold), 6 Ashtanga Namaskara
(exhale), 7 Bhujangasana (inhale), 8 Parvatasana (exhale), 9 Ashwa
Sanchalanasana other leg (inhale, lead leg), 10 Padahastasana
(exhale), 11 Hasta Uttanasana (inhale), 12 Pranamasana (exhale).
Each stage SHALL show Sanskrit + English name, breath cue, and a
form cue line.

#### Scenario: Step through a round
- **WHEN** the user advances from stage 12
- **THEN** round 2 begins at stage 1 and the lead leg swaps

### Requirement: Lead-leg alternation
Rounds SHALL alternate the lead leg (stage 4/9): odd rounds right leg
forward first, even rounds left. The guide SHALL display which leg
leads this round.

### Requirement: Counts toward Surya target
Completing guide rounds SHALL log against the Surya Namaskar slot
(108/day target) through the normal session path — the guide is a
tracking surface, not a separate log.
