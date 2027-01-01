# Kata database

The schema is authored here as **PostgreSQL DDL** — the single source of truth —
and applied to both targets:

| Target | Engine | How |
|--------|--------|-----|
| **Cloud** | Supabase / PostgreSQL | `dbd apply` |
| **Local** | SQLite (offline-first app) | `dbd emit --dialect sqlite` |

The local app never needs the cloud to work. `kata-db` consumes the emitted
SQLite schema; Supabase holds the same tables for sync + the shared catalog.

## Layout

```
database/
├── design.yaml                 # project + schemas + targets
├── ddl/
│   ├── table/<schema>/<name>.ddl   # full create-table statements (no alters)
│   └── view/<schema>/<name>.ddl
├── import/                     # seed data files (CSV/JSON) for staging import
├── policies/                   # row-level security policies (cloud)
└── migrations/                 # baseline snapshots (after first release)
```

## Commands

Run from `database/`:

```bash
dbd inspect              # validate design.yaml + DDL
dbd combine              # merge all DDL into one script
dbd apply                # apply to $DATABASE_URL (cloud)
dbd emit --dialect sqlite -f .tmp.sqlite.sql   # then move → ../crates/kata-db/sqlite.sql
dbd import               # load import/ staging data
dbd dbml                 # generate DBML
dbd reset                # drop managed objects (guarded)
dbd snapshot / migrate   # versioned schema workflow (post-release)
```

> `dbd emit` refuses output paths outside `database/` — emit to a file inside
> the project, then move it to `crates/kata-db/sqlite.sql` (embedded by the
> crate via `include_str!`; its schema-coverage test fails loudly when the
> emitted file drifts from the DDL).

## Conventions

- **Full DDL, no alters** — every file is a complete `create table`. Migrations
  begin after the first stable release (`dbd snapshot` + `dbd migrate`).
- **Sync columns** on every user-owned table (see `docs/prd/08-schema.md`):
  `id` (uuid PK), `user_id`, `created_at`, `updated_at`, `sync_version`,
  `is_deleted`.
- **Seeding via staging** — import data lands in staging tables first; promotion
  is timestamp-guarded so it never overwrites live rows (org convention).
- **RLS** — owner-only policies (`user_id = auth.uid()`) for user-plane tables;
  catalog plane is public-read, submission-write.

## Seeding (master data, dev-only)

Seed data lands in `staging` tables first and is promoted by
`ddl/procedure/staging/import_*.ddl` with a **timestamp guard**:

```bash
dbd apply -d $DATABASE_URL -e dev    # schema (incl. staging + procedures)
dbd import -d $DATABASE_URL -e dev   # load staging CSVs → promote → live tables
```

- **Fixtures** live at `import/dev/staging/*.csv` (dev environment only —
  `dbd import` with `-e dev` never runs against a prod-marked database).
  Content: 15 programs, 167 workouts, 16 calendars, 620 calendar entries —
  derived from the legacy workbook's `Programs`/`Sessions` sheets plus the
  `~/Fitness` program folders (names, structure, durations only — no personal
  history, no personal file paths). The `user_id` is the fixed fixture seed
  user `11111111-1111-4111-8111-111111111111`.
- **Guard semantics** (verified end-to-end on Postgres 17): inserts are
  idempotent (`on conflict (id) do nothing`); a re-seeded fixture refreshes a
  **pristine** row only when the staged `updated_at` is newer; a row the app
  has touched (newer `updated_at`) is never overwritten. `calendar_entries`
  (child table, no timestamps) promotes insert-only.
- **Regenerating**: the generator reads the legacy workbook at runtime and is
  deterministic (UUIDv5 ids, fixed `FIXTURE_TS`). Bump `FIXTURE_TS` to publish
  corrected fixtures. The generator itself is not committed (it reads
  personal file paths); regeneration notes live in
  `docs/specs/import.md` §Seed / fixture strategy.

## Schema inventory

| Schema | Purpose |
|--------|---------|
| `extensions` | uuid-ossp, pgcrypto, vector |
| `config` | settings, enums, registries |
| `content` | programs, workouts, exercises, routines, calendars, media refs |
| `tracking` | logs, meals, measurements, assessments, meditation |
| `catalog` | shared master catalog (programs/workouts/media/docs) + trust |
| `user_data` | profiles, subscriptions, shared plans, share links, trainers |
| `ai` | embeddings, form analyses, media timelines |

> The full table set is being authored from `docs/prd/08-schema.md` and
> tracked in `docs/specs/database-schema.md`. Only `config` is scaffolded so far.
