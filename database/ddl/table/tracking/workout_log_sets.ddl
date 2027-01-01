set search_path to tracking, extensions;

create table if not exists workout_log_sets (
  id                       uuid primary key default gen_random_uuid()
, workout_log_id           uuid not null references workout_logs (id)
, exercise_id              uuid references metadata.exercises (id)
, set_number               integer not null
, reps                     text
, weight                   real
, weight_unit              text check (weight_unit in ('kg', 'lbs'))
, weight_type              text check (weight_type in ('bodyweight', 'dumbbell', 'kettlebell', 'barbell', 'cable', 'machine', 'band', 'other'))
, planned_weight           real
, duration                 interval
, rest                     interval
, notes                    text
, unique (workout_log_id, set_number)
);

create index if not exists idx_workout_log_sets_workout_log_id on workout_log_sets (workout_log_id);

create index if not exists idx_workout_log_sets_exercise_id on workout_log_sets (exercise_id);

comment on table workout_log_sets is
  'Per-exercise sets (R-4-6). reps is text — legacy values are ranges/fuzzy (6-8, Max-2, Submax; R-3-12 normalization) and are app-parsed for sums.';
