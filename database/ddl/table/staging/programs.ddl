set search_path to staging, extensions;

create table if not exists staging.programs (
  id                 uuid primary key
, user_id            uuid not null
, name               text not null
, description        text
, duration_days      integer
, difficulty         text check (difficulty in ('beginner', 'intermediate', 'advanced', 'expert'))
, program_type       text
, source             text not null default 'commercial' check (source in ('commercial', 'user_created', 'catalog'))
, origin             jsonb
, cover_image_url    text
, tags               jsonb not null default '[]'
, coach              text
, equipment_needed   jsonb not null default '[]'
, catalog_program_id uuid
, created_at         timestamptz not null default now()
, updated_at         timestamptz not null default now()
);

comment on table staging.programs is
  'Seed landing table for content.programs (seeding via staging, database/README.md). Loaded from import/dev/staging/programs.csv; promoted by staging.import_programs().';
