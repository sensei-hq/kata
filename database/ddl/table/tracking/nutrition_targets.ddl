set search_path to tracking, extensions;

create table if not exists nutrition_targets (
  id                       uuid primary key default gen_random_uuid()
, user_id                  uuid not null references auth.users (id) on delete cascade
, target_type              text not null check (target_type in ('cutting', 'bulking', 'maintenance'))
, protein_g                real
, fat_g                    real
, carbs_g                  real
, calories                 real
, start_date               date not null
, end_date                 date
, notes                    text
, created_at               timestamptz not null default now()
, updated_at               timestamptz not null default now()
, sync_version             bigint not null default 0
, is_deleted               boolean not null default false
);

create index if not exists idx_nutrition_targets_user_id on nutrition_targets (user_id);

create index if not exists idx_nutrition_targets_updated_at on nutrition_targets (updated_at);

comment on table nutrition_targets is
  'Daily macro goals with type and date range (PRD §4.8); seeds from tracker.json (PRD §2.11).';
