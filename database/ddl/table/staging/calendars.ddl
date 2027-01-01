set search_path to staging, extensions;

create table if not exists calendars (
  user_id                  uuid not null
, program_name             text not null
, name                     text not null
, duration_weeks           integer
, days_per_week            integer
, origin                   text not null default 'builtin' check (origin in ('builtin', 'extracted', 'searched', 'hand', 'catalog'))
, created_at               timestamptz not null default now()
, updated_at               timestamptz not null default now()
);

comment on table staging.calendars is
  'Seed landing table for metadata.calendars. program_name resolves to metadata.programs (user_id, name) at promotion; the calendar id is generated, upsert on (program_id, name).';
