set search_path to staging, extensions;

-- Promote staged calendars, resolving program_name -> metadata.programs on
-- (user_id, name). A row whose program is unknown is silently skipped (the
-- join drops it) — import_10_programs must land first (numbering ensures
-- it: 10 < 20 < 30 < 40 in dbd's alphabetical import pass). Upsert on
-- (program_id, name) with the usual strictly-newer timestamp guard.

create or replace procedure staging.import_20_calendars() language plpgsql as $$
begin
  insert into metadata.calendars (
    user_id, program_id, name, duration_weeks, days_per_week, origin,
    created_at, updated_at, sync_version, is_deleted)
  select
    s.user_id, p.id, s.name, s.duration_weeks, s.days_per_week, s.origin,
    s.created_at, s.updated_at, 0, false
  from staging.calendars s
  join metadata.programs p
    on p.user_id = s.user_id and p.name = s.program_name
  on conflict (program_id, name) do update set
    duration_weeks = excluded.duration_weeks,
    days_per_week = excluded.days_per_week,
    origin = excluded.origin,
    updated_at = excluded.updated_at,
    sync_version = metadata.calendars.sync_version + 1
  where excluded.updated_at > metadata.calendars.updated_at;
end;
$$;
