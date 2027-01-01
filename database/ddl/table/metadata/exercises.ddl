set search_path to metadata, extensions;

create table if not exists exercises (
  id                       uuid primary key default gen_random_uuid()
, user_id                  uuid not null references auth.users (id) on delete cascade
, name                     text not null
, description              text
, exercise_type            text check (exercise_type in ('strength', 'cardio', 'stretch', 'mobility', 'balance', 'other'))
, muscle_groups            jsonb not null default '[]'
, equipment_needed         jsonb not null default '[]'
, default_sets             integer
, default_reps             integer
, default_duration         interval
, default_rest_sec         integer
, anim_url                 text
, variants                 jsonb not null default '[]'
, stages                   jsonb not null default '[]'
, catalog_exercise_id      uuid
, created_at               timestamptz not null default now()
, updated_at               timestamptz not null default now()
, sync_version             bigint not null default 0
, is_deleted               boolean not null default false
, unique (user_id, name)
);

create index if not exists idx_exercises_user_id on exercises (user_id);

create index if not exists idx_exercises_updated_at on exercises (updated_at);

comment on table exercises is
  'A single movement, reusable across routines and workouts (PRD §2.4). Reps OR duration, not both. anim_url/variants/stages carry the public chibi presentation (DR-28): variants = [{name, difficulty_rank}], stages = [{name, sanskrit?, cue?, breath?, anim?, lead_leg?}] for multi-stage exercises (empty = single loop). Personal media never lands here — public asset refs only. catalog_exercise_id FK lands with the catalog schema (Phase 3).';
