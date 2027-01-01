# Change: Apple Health sync (watch + Renpho scale)

## Why
Jerry tracks start/stop on Apple Watch; Renpho weight lands in Apple
Health. Kata sessions already store start/stop/pause timestamps as
the join key — merge HR/calories/weight onto sessions.

## What Changes
- Step 1: Apple Health export import (PRD R-3-10/R-3-11): match
  workouts to kata sessions by timestamp overlap (±90 min same-day
  window, OQ-15), attach HR avg/max + calories, dedup by source id,
  never overwrite kata reps/times. Weight samples merge into weights.
- Step 2: native iOS/watchOS companion (HealthKit) for live sync;
  watch start/stop controls a kata session.

## Impact
- Affected specs: web-pwa-tracking (session timestamps)
- Affected code: import module, session schema (health fields),
  later `apps/ios` + watch app
- Note: a PWA cannot read HealthKit — do not attempt in web slice
