set search_path to staging, extensions;

-- Promote staged seed calendar entries into content.calendar_entries.
-- Insert-only: a child table with no timestamps to guard — existing rows are
-- never overwritten (database/README.md — seeding via staging).

create or replace procedure staging.import_calendar_entries() language plpgsql as $$
begin
  insert into content.calendar_entries (
    id, calendar_id, week_number, day_of_week, session_number, workout_id, notes)
  select
    s.id, s.calendar_id, s.week_number, s.day_of_week, s.session_number,
    s.workout_id, s.notes
  from staging.calendar_entries s
  on conflict (id) do nothing;
end;
$$;
