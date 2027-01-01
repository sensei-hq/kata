set search_path to staging, extensions;

create table if not exists programs (
  user_id                  uuid not null
, name                     text not null
, description              text
, duration_days            integer
, difficulty               text check (difficulty in ('beginner', 'intermediate', 'advanced', 'expert'))
, program_type             text
, source                   text not null default 'commercial' check (source in ('commercial', 'user_created', 'catalog'))
, origin                   jsonb
, cover_image_url          text
, tags                     jsonb not null default '[]'
, coach                    text
, equipment_needed         jsonb not null default '[]'
, catalog_program_id       uuid
, created_at               timestamptz not null default now()
, updated_at               timestamptz not null default now()
);

comment on table staging.programs is
  'Seed landing table for metadata.programs (seeding via staging, database/README.md). No surrogate id: rows carry the natural key (user_id, name) and staging.import_10_programs() generates ids on promotion, upserting on that key.';
