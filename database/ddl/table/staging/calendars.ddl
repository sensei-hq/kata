set search_path to staging, extensions;

create table if not exists staging.calendars (
  id             uuid primary key
, user_id        uuid not null
, program_id     uuid not null
, name           text not null
, duration_weeks integer
, days_per_week  integer
, origin         text not null default 'builtin' check (origin in ('builtin', 'extracted', 'searched', 'hand', 'catalog'))
, created_at     timestamptz not null default now()
, updated_at     timestamptz not null default now()
);

comment on table staging.calendars is
  'Seed landing table for content.calendars. Loaded from import/dev/staging/calendars.csv; promoted by staging.import_calendars().';
