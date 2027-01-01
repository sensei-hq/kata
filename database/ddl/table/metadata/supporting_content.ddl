set search_path to metadata, extensions;

create table if not exists supporting_content (
  id                       uuid primary key default gen_random_uuid()
, user_id                  uuid not null references auth.users (id) on delete cascade
, program_id               uuid references programs (id)
, workout_id               uuid references workouts (id)
, title                    text not null
, kind                     text not null default 'other' check (kind in ('nutrition', 'guidelines', 'equipment', 'technique', 'other'))
, source                   text not null default 'imported' check (source in ('imported', 'derived', 'user_written', 'catalog'))
, body                     text
, derived_from             jsonb
, created_at               timestamptz not null default now()
, updated_at               timestamptz not null default now()
, sync_version             bigint not null default 0
, is_deleted               boolean not null default false
);

create index if not exists idx_supporting_content_user_id on supporting_content (user_id);

create index if not exists idx_supporting_content_updated_at on supporting_content (updated_at);

create index if not exists idx_supporting_content_program_id on supporting_content (program_id);

comment on table supporting_content is
  'Reading material linked to programs and/or workouts (PRD §2.8, R-2-5). derived_from = provenance JSON (media, timestamps, quotes) for transcript-derived docs.';
