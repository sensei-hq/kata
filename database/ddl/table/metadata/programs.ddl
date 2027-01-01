set search_path to metadata, extensions;

create table if not exists programs (
  id                       uuid primary key default gen_random_uuid()
, user_id                  uuid not null references auth.users (id) on delete cascade
, name                     text not null
, description              text
, duration_days            integer
, difficulty               text check (difficulty in ('beginner', 'intermediate', 'advanced', 'expert'))
, program_type             text
, source                   text not null default 'user_created' check (source in ('commercial', 'user_created', 'catalog'))
, origin                   jsonb
, cover_image_url          text
, tags                     jsonb not null default '[]'
, coach                    text
, equipment_needed         jsonb not null default '[]'
, catalog_program_id       uuid
, created_at               timestamptz not null default now()
, updated_at               timestamptz not null default now()
, sync_version             bigint not null default 0
, is_deleted               boolean not null default false
, unique (user_id, name)
);

create index if not exists idx_programs_user_id on programs (user_id);

create index if not exists idx_programs_updated_at on programs (updated_at);

comment on table programs is
  'Named fitness programs grouping workouts (PRD §2.2, R-2-1). origin = import provenance (kind + detail). catalog_program_id FK lands with the catalog schema (Phase 3).';
