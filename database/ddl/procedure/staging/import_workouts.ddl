set search_path to staging, extensions;

-- Promote staged seed workouts into content.workouts with a timestamp guard
-- (see staging.import_programs for the guard's semantics).

create or replace procedure staging.import_workouts() language plpgsql as $$
begin
  insert into content.workouts (
    id, user_id, program_id, name, description, duration, workout_type,
    muscle_groups, intensity, equipment_needed, kind, calories_estimate,
    cooldown, tags, catalog_workout_id, sort_order,
    created_at, updated_at, sync_version, is_deleted)
  select
    s.id, s.user_id, s.program_id, s.name, s.description, s.duration,
    s.workout_type, s.muscle_groups, s.intensity, s.equipment_needed, s.kind,
    s.calories_estimate, s.cooldown, s.tags, s.catalog_workout_id,
    s.sort_order, s.created_at, s.updated_at, 0, false
  from staging.workouts s
  on conflict (id) do nothing;

  update content.workouts c set
    program_id = s.program_id, name = s.name, description = s.description,
    duration = s.duration, workout_type = s.workout_type,
    muscle_groups = s.muscle_groups, intensity = s.intensity,
    equipment_needed = s.equipment_needed, kind = s.kind,
    calories_estimate = s.calories_estimate, cooldown = s.cooldown,
    tags = s.tags, catalog_workout_id = s.catalog_workout_id,
    sort_order = s.sort_order, updated_at = s.updated_at,
    sync_version = c.sync_version + 1
  from staging.workouts s
  where c.id = s.id
    and s.updated_at > c.updated_at;
end;
$$;
