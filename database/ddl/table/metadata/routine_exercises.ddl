set search_path to metadata, extensions;

create table if not exists routine_exercises (
  id                       uuid primary key default gen_random_uuid()
, routine_id               uuid not null references routines (id)
, exercise_id              uuid not null references exercises (id)
, sort_order               integer not null default 0
, sets_override            integer
, reps_override            integer
, duration_override        interval
, rest_override            interval
, notes                    text
);

create index if not exists idx_routine_exercises_routine_id on routine_exercises (routine_id);

create index if not exists idx_routine_exercises_exercise_id on routine_exercises (exercise_id);

comment on table routine_exercises is
  'Ordered exercises within a routine, with per-routine overrides of sets/reps/duration/rest (PRD §2.5).';
