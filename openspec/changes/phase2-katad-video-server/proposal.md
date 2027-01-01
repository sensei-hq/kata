# Change: Phase 2 — katad server, SQLite, video serving

## Why
PWA slice proves tracking, but phone/TV need the Mac to serve the app
and videos (Plex-style), and data needs a durable home beyond one
browser's IndexedDB.

## What Changes
- `katad` (Rust/Axum) serves `apps/web` build + program folders with
  HTTP range requests; Tailscale HTTPS so iPhone PWA installs and TV
  browser can play/track.
- SQLite becomes system of record (dbd schema in `database/`); PWA
  JSON export imports into it; PWA becomes thin client with offline
  queue + sync.
- Cover/poster extraction from program folders; media scan/relink
  (PRD R-3-1/R-3-8).

## Impact
- Affected specs: web-pwa-tracking, video-session, les-mills-calendar
- Affected code: `crates/kata-server`, `crates/kata-db`,
  `crates/media-scan`, `apps/web` storage adapter, `database/`
- Depends on: PRD ch. 02/03/06/08; OQ-6/OQ-11/OQ-19 assumptions hold
