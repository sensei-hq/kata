set search_path to staging, extensions;

-- Promote staged calendar entries (insert-only: a child table with no
-- timestamps to guard — existing rows are never overwritten). Parents
-- resolve by natural key, scoped to the owning user: (program_name,
-- calendar_name) -> metadata.calendars via its program, workout_name ->
-- metadata.workouts within that program (null workout_name = rest day).
-- Rows whose calendar is unknown are silently skipped by the join;
-- import_20_calendars and import_30_workouts land first (numbering).

create or replace procedure staging.import_40_calendar_entries() language plpgsql as $$
begin
  insert into metadata.calendar_entries (
    calendar_id, week_number, day_of_week, session_number, workout_id, notes)
  select
    c.id, s.week_number, s.day_of_week, s.session_number, w.id, s.notes
  from staging.calendar_entries s
  join metadata.programs p
    on p.user_id = s.user_id and p.name = s.program_name
  join metadata.calendars c
    on c.program_id = p.id and c.name = s.calendar_name
  left join metadata.workouts w
    on w.program_id = p.id and w.name = s.workout_name
  on conflict (calendar_id, week_number, day_of_week, session_number) do nothing;
end;
$$;
