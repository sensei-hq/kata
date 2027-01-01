set search_path to staging, extensions;

-- Promote staged workouts, resolving program_name -> metadata.programs on
-- (user_id, name). Unknown-program rows are silently skipped by the join
-- (import_10_programs lands first — numbering 10/20/30/40). Upsert on
-- (program_id, name) with the strictly-newer timestamp guard.

create or replace procedure staging.import_30_workouts() language plpgsql as $$
begin
  insert into metadata.workouts (
    user_id, program_id, name, description, duration, workout_type,
    muscle_groups, intensity, equipment_needed, kind, calories_estimate,
    cooldown, tags, catalog_workout_id, sort_order,
    created_at, updated_at, sync_version, is_deleted)
  select
    s.user_id, p.id, s.name, s.description, s.duration, s.workout_type,
    s.muscle_groups, s.intensity, s.equipment_needed, s.kind,
    s.calories_estimate, s.cooldown, s.tags, s.catalog_workout_id,
    s.sort_order, s.created_at, s.updated_at, 0, false
  from staging.workouts s
  join metadata.programs p
    on p.user_id = s.user_id and p.name = s.program_name
  on conflict (program_id, name) do update set
    description = excluded.description,
    duration = excluded.duration,
    workout_type = excluded.workout_type,
    muscle_groups = excluded.muscle_groups,
    intensity = excluded.intensity,
    equipment_needed = excluded.equipment_needed,
    kind = excluded.kind,
    calories_estimate = excluded.calories_estimate,
    cooldown = excluded.cooldown,
    tags = excluded.tags,
    catalog_workout_id = excluded.catalog_workout_id,
    sort_order = excluded.sort_order,
    updated_at = excluded.updated_at,
    sync_version = metadata.workouts.sync_version + 1
  where excluded.updated_at > metadata.workouts.updated_at;
end;
$$;
