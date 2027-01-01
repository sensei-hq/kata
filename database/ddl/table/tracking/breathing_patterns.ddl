set search_path to tracking, extensions;

create table if not exists breathing_patterns (
  id                       uuid primary key default gen_random_uuid()
, user_id                  uuid not null references auth.users (id) on delete cascade
, name                     text not null
, inhale                   interval not null
, hold_in                  interval not null default '00:00:00'::interval
, exhale                   interval not null
, hold_out                 interval not null default '00:00:00'::interval
, rounds                   integer not null default 0
, notes                    text
, created_at               timestamptz not null default now()
, updated_at               timestamptz not null default now()
, sync_version             bigint not null default 0
, is_deleted               boolean not null default false
);

create index if not exists idx_breathing_patterns_user_id on breathing_patterns (user_id);

create index if not exists idx_breathing_patterns_updated_at on breathing_patterns (updated_at);

comment on table breathing_patterns is
  'User-defined custom breathing patterns; rounds 0 = continuous (PRD §4.10).';
