set search_path to staging, extensions;

create table if not exists calendar_entries (
  user_id                  uuid not null
, program_name             text not null
, calendar_name            text not null
, week_number              integer not null
, day_of_week              integer not null check (day_of_week between 1 and 7)
, session_number           integer not null default 1
, workout_name             text
, notes                    text
);

comment on table staging.calendar_entries is
  'Seed landing table for metadata.calendar_entries (insert-only promotion). Parents resolve by natural key: (program_name, calendar_name) -> calendar, workout_name -> workout within the program (null = rest day).';
