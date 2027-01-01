set search_path to metadata, extensions;

create table if not exists workouts (
  id                       uuid primary key default gen_random_uuid()
, user_id                  uuid not null references auth.users (id) on delete cascade
, program_id               uuid references programs (id)
, name                     text not null
, description              text
, duration                 interval
, workout_type             text check (workout_type in ('strength', 'hiit', 'cardio', 'yoga', 'pilates', 'flexibility', 'recovery', 'combat', 'dance', 'balance', 'steps', 'other'))
, muscle_groups            jsonb not null default '[]'
, intensity                text check (intensity in ('low', 'moderate', 'high', 'extreme'))
, equipment_needed         jsonb not null default '[]'
, kind                     text not null default 'video' check (kind in ('video', 'routine'))
, calories_estimate        integer
, cooldown                 interval
, tags                     jsonb not null default '[]'
, catalog_workout_id       uuid
, sort_order               integer
, created_at               timestamptz not null default now()
, updated_at               timestamptz not null default now()
, sync_version             bigint not null default 0
, is_deleted               boolean not null default false
, unique (program_id, name)
);

create index if not exists idx_workouts_user_id on workouts (user_id);

create index if not exists idx_workouts_updated_at on workouts (updated_at);

create index if not exists idx_workouts_program_id on workouts (program_id);

comment on table workouts is
  'A single exercise session — the atomic unit (PRD §2.3, R-2-2). kind: video (one media ref) or routine (ordered exercises). catalog_workout_id FK lands with the catalog schema (Phase 3).';
