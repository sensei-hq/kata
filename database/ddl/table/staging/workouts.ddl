set search_path to staging, extensions;

create table if not exists workouts (
  user_id                  uuid not null
, program_name             text not null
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
);

comment on table staging.workouts is
  'Seed landing table for metadata.workouts. Parents resolve by natural key at promotion: program_name -> metadata.programs (user_id, name); the workout id is generated, upsert on (program_id, name).';
