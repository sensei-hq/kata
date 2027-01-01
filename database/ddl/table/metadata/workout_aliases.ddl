set search_path to metadata, extensions;

create table if not exists workout_aliases (
  id                       uuid primary key default gen_random_uuid()
, user_id                  uuid not null references auth.users (id) on delete cascade
, workout_id               uuid not null references workouts (id)
, alias                    text not null
, source                   text not null default 'user' check (source in ('user', 'import', 'catalog'))
, created_at               timestamptz not null default now()
, updated_at               timestamptz not null default now()
, sync_version             bigint not null default 0
, is_deleted               boolean not null default false
);

create index if not exists idx_workout_aliases_user_id on workout_aliases (user_id);

create index if not exists idx_workout_aliases_updated_at on workout_aliases (updated_at);

create index if not exists idx_workout_aliases_workout_id on workout_aliases (workout_id);

comment on table workout_aliases is
  'Alternate names a workout is known by in legacy trackers/health exports (R-3-12). source: user (typed), import (learned from a confirmed link), catalog. Natural key (user_id, lower(alias)).';
