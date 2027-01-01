set search_path to tracking, extensions;

create table if not exists supplements (
  id                       uuid primary key default gen_random_uuid()
, user_id                  uuid not null references auth.users (id) on delete cascade
, name                     text not null
, supplement_type          text check (supplement_type in ('vitamin', 'mineral', 'protein', 'amino_acid', 'pre_workout', 'fat_burner', 'other'))
, default_dose             text
, frequency                text check (frequency in ('daily', 'twice_daily', 'pre_workout', 'post_workout', 'as_needed'))
, notes                    text
, created_at               timestamptz not null default now()
, updated_at               timestamptz not null default now()
, sync_version             bigint not null default 0
, is_deleted               boolean not null default false
);

create index if not exists idx_supplements_user_id on supplements (user_id);

create index if not exists idx_supplements_updated_at on supplements (updated_at);

comment on table supplements is
  'User-defined supplement definitions (dose/frequency) for the daily checklist (PRD §4.8).';
