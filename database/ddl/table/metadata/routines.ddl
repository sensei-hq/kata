set search_path to metadata, extensions;

create table if not exists routines (
  id                       uuid primary key default gen_random_uuid()
, user_id                  uuid not null references auth.users (id) on delete cascade
, name                     text not null
, description              text
, routine_type             text not null default 'custom' check (routine_type in ('warmup', 'main', 'cooldown', 'custom'))
, estimated_duration       interval
, created_at               timestamptz not null default now()
, updated_at               timestamptz not null default now()
, sync_version             bigint not null default 0
, is_deleted               boolean not null default false
);

create index if not exists idx_routines_user_id on routines (user_id);

create index if not exists idx_routines_updated_at on routines (updated_at);

comment on table routines is
  'A reusable ordered sequence of exercises (PRD §2.5) — attachable to many workouts.';
