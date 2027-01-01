set search_path to tracking, extensions;

create table if not exists recipes (
  id                       uuid primary key default gen_random_uuid()
, user_id                  uuid not null references auth.users (id) on delete cascade
, name                     text not null
, description              text
, ingredients              jsonb
, protein_per_serving      real
, fat_per_serving          real
, carbs_per_serving        real
, fiber_per_serving        real
, calories_per_serving     real
, servings                 integer
, prep_time                interval
, prep_notes               text
, tags                     jsonb not null default '[]'
, dietary_labels           jsonb not null default '[]'
, goal_alignment           text check (goal_alignment in ('cutting', 'bulking', 'maintenance', 'recomp'))
, source                   text not null default 'personal' check (source in ('personal', 'catalog'))
, photo_url                text
, catalog_recipe_id        uuid
, created_at               timestamptz not null default now()
, updated_at               timestamptz not null default now()
, sync_version             bigint not null default 0
, is_deleted               boolean not null default false
);

create index if not exists idx_recipes_user_id on recipes (user_id);

create index if not exists idx_recipes_updated_at on recipes (updated_at);

comment on table recipes is
  'Reusable personal food/recipe library (R-4-9, PRD §4.8); seeds from the legacy Calories sheet (PRD §2.11). catalog_recipe_id FK lands with the catalog schema (Phase 3).';
