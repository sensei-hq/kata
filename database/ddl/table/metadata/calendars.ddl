set search_path to metadata, extensions;

create table if not exists calendars (
  id                       uuid primary key default gen_random_uuid()
, user_id                  uuid not null references auth.users (id) on delete cascade
, program_id               uuid references programs (id)
, name                     text not null
, duration_weeks           integer
, days_per_week            integer
, origin                   text not null default 'hand' check (origin in ('builtin', 'extracted', 'searched', 'hand', 'catalog'))
, created_at               timestamptz not null default now()
, updated_at               timestamptz not null default now()
, sync_version             bigint not null default 0
, is_deleted               boolean not null default false
, unique (program_id, name)
);

create index if not exists idx_calendars_user_id on calendars (user_id);

create index if not exists idx_calendars_updated_at on calendars (updated_at);

create index if not exists idx_calendars_program_id on calendars (program_id);

comment on table calendars is
  'Day-by-day schedules: "what do I do today" (PRD §2.6). origin: builtin (shipped with program) | extracted (OCR/PDF) | searched (web) | hand (user-built) | catalog (adopted).';
