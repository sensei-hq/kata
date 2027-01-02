# Kata — Project Context

Personal fitness content management & training tracking. Users import
programs they already own (local video files, YouTube, purchased site
programs), organize them into programs + calendars, follow a plan day by
day, and track execution on any device. Kata stores references, not
videos. Local-first and offline-complete; cloud is an enhancement.

## Stack

| Layer | Technology |
|-------|------------|
| Web PWA (current slice) | SvelteKit + Svelte 5 + TypeScript, static adapter, IndexedDB |
| Daemon | TypeScript/Bun (`apps/daemon`) — LAN media catalog/server: scans fitness folders, joins shared metadata, serves media jailed at home |
| CLI | Rust `kata` — thin HTTP client |
| Local DB | SQLite (schema emitted from `database/`, dbd) |
| Cloud DB | Supabase / PostgreSQL |
| Desktop (later) | Tauri 2 + SvelteKit, Rokkit + UnoCSS |
| JS toolchain | Bun workspaces (`apps/*`, `packages/*`) |

## Core model (PRD 12, DR-1…44)

Exercise → Workout (ordered tracks/items) → Program → Calendar (days,
with repetition rule R-12-1) → Plan (foundation overlay + queued blocks,
R-12-4) → day resolved to N ordered slots (R-12-3) → Session log (day,
start/stop timestamps, pause intervals, planned vs actual) + Rep log.
Every record: UUID, `userId` (canonical email-hash id; local
sentinel only before first sign-in, OQ-19), created/updated timestamps. Session timestamps are
the join key for Apple Health merging; kata data is source of truth,
health data attaches. Durations are integer seconds (DR-12). Closed
vocabularies are PG enums upstream, text+CHECK in the SQLite emit (DR-1).

## Conventions

- PRD-first: requirements `R-<chapter>-<n>` originate in the private
  PRD (`kata-docs`), mirrored here as specs; cite IDs from specs/tests.
- TDD, zero lint/test errors, verify before claiming done.
- Gate is magic-link only (DR-40); the signed-out cached state always
  shows the local-only nav pill (DR-43). Record-existence proof comes
  only from the real-Supabase e2e spec (see e2e-verification.md).
- Device roles: one PWA core, wrappers per surface (DR-44, PRD 06 §6.8).
- Indigo accent `#6366f1`; filler days amber; today ringed; rest muted;
  done filled. Light/dark, mobile-first, big tap targets.
- Chibi-only tiles (DR-19): lin/shao art, static + animation asset.
- Dates are device-local (OQ-6). Partial days close at % reached, no debt.
- Never commit user media/personal data. No cloud-hosted videos.
