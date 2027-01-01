set search_path to staging, extensions;

-- Promote staged seed programs into content.programs with a timestamp guard:
-- inserts missing rows carrying the fixture's own timestamps; updates a live
-- row only when the staged row is newer, so rows the app has touched since
-- (updated_at bumped) are never overwritten (database/README.md — seeding
-- via staging).

create or replace procedure staging.import_programs() language plpgsql as $$
begin
  insert into content.programs (
    id, user_id, name, description, duration_days, difficulty, program_type,
    source, origin, cover_image_url, tags, coach, equipment_needed,
    catalog_program_id, created_at, updated_at, sync_version, is_deleted)
  select
    s.id, s.user_id, s.name, s.description, s.duration_days, s.difficulty,
    s.program_type, s.source, s.origin, s.cover_image_url, s.tags, s.coach,
    s.equipment_needed, s.catalog_program_id, s.created_at, s.updated_at, 0, false
  from staging.programs s
  on conflict (id) do nothing;

  update content.programs c set
    name = s.name, description = s.description, duration_days = s.duration_days,
    difficulty = s.difficulty, program_type = s.program_type, source = s.source,
    origin = s.origin, cover_image_url = s.cover_image_url, tags = s.tags,
    coach = s.coach, equipment_needed = s.equipment_needed,
    catalog_program_id = s.catalog_program_id, updated_at = s.updated_at,
    sync_version = c.sync_version + 1
  from staging.programs s
  where c.id = s.id
    and s.updated_at > c.updated_at;
end;
$$;
