set search_path to staging, extensions;

-- Promote staged seed programs into metadata.programs. Natural-key upsert on
-- (user_id, name): ids are generated here, never carried by the datafile.
-- Updates apply only when the staged row is strictly newer (timestamp
-- guard), so rows the app has touched since are never overwritten.
-- Numbered: dbd's import pass calls staging procedures alphabetically, and
-- parents must land before children (sensei staging pattern).

create or replace procedure staging.import_10_programs() language plpgsql as $$
begin
  insert into metadata.programs (
    user_id, name, description, duration_days, difficulty, program_type,
    source, origin, cover_image_url, tags, coach, equipment_needed,
    catalog_program_id, created_at, updated_at, sync_version, is_deleted)
  select
    s.user_id, s.name, s.description, s.duration_days, s.difficulty,
    s.program_type, s.source, s.origin, s.cover_image_url, s.tags, s.coach,
    s.equipment_needed, s.catalog_program_id, s.created_at, s.updated_at, 0, false
  from staging.programs s
  on conflict (user_id, name) do update set
    description = excluded.description,
    duration_days = excluded.duration_days,
    difficulty = excluded.difficulty,
    program_type = excluded.program_type,
    source = excluded.source,
    origin = excluded.origin,
    cover_image_url = excluded.cover_image_url,
    tags = excluded.tags,
    coach = excluded.coach,
    equipment_needed = excluded.equipment_needed,
    catalog_program_id = excluded.catalog_program_id,
    updated_at = excluded.updated_at,
    sync_version = metadata.programs.sync_version + 1
  where excluded.updated_at > metadata.programs.updated_at;
end;
$$;
