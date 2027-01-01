set search_path to staging, extensions;

create table if not exists exercises (
  user_id                  uuid not null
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
);

comment on table staging.exercises is
  'Seed landing table for metadata.exercises. Natural key (user_id, name); staging.import_05_exercises() generates ids on promotion and upserts on that key.';
