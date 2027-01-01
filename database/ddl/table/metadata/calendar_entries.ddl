set search_path to metadata, extensions;

create table if not exists calendar_entries (
  id                       uuid primary key default gen_random_uuid()
, calendar_id              uuid not null references calendars (id)
, week_number              integer not null
, day_of_week              integer not null check (day_of_week between 1 and 7)
, session_number           integer not null default 1
, workout_id               uuid references workouts (id)
, notes                    text
, unique (calendar_id, week_number, day_of_week, session_number)
);

create index if not exists idx_calendar_entries_calendar_id on calendar_entries (calendar_id);

create index if not exists idx_calendar_entries_workout_id on calendar_entries (workout_id);

comment on table calendar_entries is
  'Workouts mapped to week/day (1=Mon…7=Sun) with session ordering for multi-session days (legacy Sequence, PRD §2.6). workout_id null = rest day / notes-only entry.';
