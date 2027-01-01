# video-session Specification

## Purpose
In-PWA video playback for workout tracks (PRD R-11-3 option B,
R-12-7 session fidelity). Videos stay local; kata never uploads or
copies them — references only.

## Requirements

### Requirement: Folder grant playback
On Chrome/Mac the system SHALL request a folder grant
(`showDirectoryPicker`) for the program folder, persist the handle in
IndexedDB, re-request permission on return visits, match track to
filename, and play via object URL inside the session screen.
Fallbacks: single-file picker, or filename-only timer. Start SHALL open
the session screen; done state only after Stop & log.

#### Scenario: First Les Mills session
- **WHEN** the user grants `~/Fitness/Les Mills Combat` and starts
  COMBAT 30
- **THEN** `03 Combat 30 - Kick Start.mp4` plays in-session and the
  program cover loads from the same folder

### Requirement: Immersive overlay controls
Video SHALL fill the session stage with overlay controls only (no
stacked timer/buttons, no native controls): title, elapsed+pause chip,
center play/pause, seek bar with video time, mute, fullscreen,
Discard, Stop & log. Overlay SHALL auto-hide ~2.5s after play, return
on tap/move, and stay visible while paused.

### Requirement: One toggle for video and clock
Play/pause (button, Space/k, video events) SHALL pause/resume video
and session timer together through a single idempotent state change;
each pause interval SHALL be recorded exactly once. Autoplay-blocked
or ended video SHALL pause the session rather than run against a
frozen video.

#### Scenario: Pause mid-workout
- **WHEN** the user pauses the video
- **THEN** overlay stays visible, session clock stops, and one pause
  interval is tagged for later Health matching

### Requirement: Completion vs partial, with resume
Stop & log SHALL classify by video position: completed at the learned
content-end timestamp or ≥95% of duration (trainer-advice/credits tail
skippable), otherwise partial. Partial tracks SHALL show amber ◐ with
% watched, offer Resume (same session, seek to saved position, clock
continues) / Restart / Mark complete, and SHALL NOT count toward day
done or unlock the next track. "Mark complete anyway" before the
threshold SHALL persist that position as the workout's learned
content-end for future sessions. Filename-only sessions SHALL ask
Completed/Partial on stop.

#### Scenario: Stopped halfway
- **WHEN** the user stops at 62% watched and chooses Resume later
- **THEN** the track is partial ◐ 62%, and Resume continues from there
