set search_path to staging, extensions;

-- Promote staged exercises into metadata.exercises. Natural-key upsert on
-- (user_id, name) with the strictly-newer timestamp guard (see
-- import_10_programs). Numbered 05 so exercises land before calendars /
-- workouts / entries in dbd's alphabetical import pass.

create or replace procedure staging.import_05_exercises() language plpgsql as $$
begin
  insert into metadata.exercises (
    user_id, name, description, exercise_type, muscle_groups, equipment_needed,
    default_sets, default_reps, default_duration, default_rest_sec, anim_url,
    variants, stages, catalog_exercise_id, created_at, updated_at,
    sync_version, is_deleted)
  select
    s.user_id, s.name, s.description, s.exercise_type, s.muscle_groups,
    s.equipment_needed, s.default_sets, s.default_reps, s.default_duration,
    s.default_rest_sec, s.anim_url, s.variants, s.stages, s.catalog_exercise_id,
    s.created_at, s.updated_at, 0, false
  from staging.exercises s
  on conflict (user_id, name) do update set
    description = excluded.description,
    exercise_type = excluded.exercise_type,
    muscle_groups = excluded.muscle_groups,
    equipment_needed = excluded.equipment_needed,
    default_sets = excluded.default_sets,
    default_reps = excluded.default_reps,
    default_duration = excluded.default_duration,
    default_rest_sec = excluded.default_rest_sec,
    anim_url = excluded.anim_url,
    variants = excluded.variants,
    stages = excluded.stages,
    catalog_exercise_id = excluded.catalog_exercise_id,
    updated_at = excluded.updated_at,
    sync_version = metadata.exercises.sync_version + 1
  where excluded.updated_at > metadata.exercises.updated_at;
end;
$$;
