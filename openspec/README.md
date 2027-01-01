# OpenSpec — Kata

Specs for agent-driven development (Muse CLI or any coding agent).
`specs/` describes current, implemented behavior. `changes/` holds proposed
work not yet built — implement a change only when Jerry asks for it, then
fold its requirements into `specs/` and archive the change.

Design authority (PRD ch. 11/12, decision register DR-1…19) lives in the
private sibling repo `kata-docs` under the shared workspace folder
(`../kata-docs/docs/`). This public repo carries code, DDL, and these
specs only; requirement IDs (`R-11-n`, `R-12-n`, `DR-n`) cite that
private authority.

## Agent workflow (read first)

1. Read `project.md` here and every spec in `specs/` touching your task.
2. For product decisions, consult the private PRD/decisions in
   `../kata-docs/docs/prd/` and `../kata-docs/docs/decisions.md`.
   New behavior: spec first (requirement + scenarios), mirror the
   requirement ID in PRD ch. 11/12, then implement TDD.
3. Zero-errors policy: `bun --filter @kata/web test`,
   `bun --filter @kata/web check`, `bun --filter @kata/web build` all
   green before claiming done. Until `apps/web` is copied into this
   repo, run them in `../kata-docs/apps/web`.
4. Full e2e screen verification per [`e2e-verification.md`](e2e-verification.md):
   every screen exercised in a real browser with a seeded synthetic
   fixture before claiming done. UI/video changes always.
5. Work on `develop`; merge to `main` when a logical feature is complete.
6. Never commit user media, personal data, exported JSON, or env files.
   Videos and cover images load at runtime from user-granted folders only.
7. Ask Jerry rather than guessing on product decisions (PRD 99, private).

## Current state (2026-12-31)

Route A web PWA slice is built in `kata-docs`: `apps/web` (SvelteKit +
Svelte 5, static PWA, IndexedDB local-first, service worker `kata-v21`).
Tracking starts 2027-01-01: Les Mills Combat filler day + Daily 108
foundation. Specs here were recreated 2026-12-31 from the finalized
PRD 12 / DR-1…19 direction, superseding the PRD-11-only specs.
