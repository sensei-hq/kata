set search_path to staging, extensions;

-- Promote staged seed calendars into content.calendars with a timestamp guard
-- (see staging.import_programs for the guard's semantics).

create or replace procedure staging.import_calendars() language plpgsql as $$
begin
  insert into content.calendars (
    id, user_id, program_id, name, duration_weeks, days_per_week, origin,
    created_at, updated_at, sync_version, is_deleted)
  select
    s.id, s.user_id, s.program_id, s.name, s.duration_weeks, s.days_per_week,
    s.origin, s.created_at, s.updated_at, 0, false
  from staging.calendars s
  on conflict (id) do nothing;

  update content.calendars c set
    program_id = s.program_id, name = s.name, duration_weeks = s.duration_weeks,
    days_per_week = s.days_per_week, origin = s.origin, updated_at = s.updated_at,
    sync_version = c.sync_version + 1
  from staging.calendars s
  where c.id = s.id
    and s.updated_at > c.updated_at;
end;
$$;
