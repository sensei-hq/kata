set search_path to staging, extensions;

create table if not exists sessions (
  user_email               text not null
, session_id               text not null
, day                      text
, kind                     text
, title                    text
, exercise_id              text
, actual_sets              integer
, actual_reps              integer
, planned_sets             integer
, planned_reps             integer
, target_reps              integer
, elapsed_sec              integer
, status                   text
, variant                  text
, start_ts                 bigint
, updated_at_ms            bigint
);

comment on table staging.sessions is
  'Landing for sessions_export CSVs (DR-29 user-data import). The user resolves by email, workouts/exercises by title natural key at promotion (staging.import_50_sessions); no surrogate ids are carried.';
