set search_path to metadata, extensions;

-- Denormalized calendar export (DR-29): one flat row per calendar entry
-- with program/calendar/workout names resolved. workout_name null = rest
-- day. (user_email, program_name, calendar_name, week_number,
-- day_of_week, session_number) is the reimport natural key.

create or replace view catalog_export as
    select pu.email         as user_email
         , p.name           as program_name
         , c.name           as calendar_name
         , w.name           as workout_name
         , w.kind           as workout_kind
         , w.duration       as workout_duration
         , e.week_number
         , e.day_of_week
         , e.session_number
         , e.notes
      from metadata.calendar_entries e
      join metadata.calendars        c
        on c.id = e.calendar_id
      join metadata.programs         p
        on p.id = c.program_id
 left join metadata.workouts         w
        on w.id = e.workout_id
 left join auth.users                pu
        on pu.id = p.user_id;
