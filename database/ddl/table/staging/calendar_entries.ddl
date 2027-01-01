set search_path to staging, extensions;

create table if not exists staging.calendar_entries (
  id             uuid primary key
, calendar_id    uuid not null
, week_number    integer not null
, day_of_week    integer not null check (day_of_week between 1 and 7)
, session_number integer not null default 1
, workout_id     uuid
, notes          text
);

comment on table staging.calendar_entries is
  'Seed landing table for content.calendar_entries. Loaded from import/dev/staging/calendar_entries.csv; promoted by staging.import_calendar_entries() (insert-only — child table, no timestamps to guard).';
