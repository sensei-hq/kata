set search_path to tracking, extensions;

create table if not exists meal_logs (
  id                       uuid primary key default gen_random_uuid()
, user_id                  uuid not null references auth.users (id) on delete cascade
, logged_date              date not null
, meal_number              integer
, name                     text not null
, ingredients              jsonb
, protein_g                real
, fat_g                    real
, carbs_g                  real
, fiber_g                  real
, calories                 real
, recipe_id                uuid references recipes (id)
, photo_url                text
, time                     text
, import_batch_id          uuid references import_batches (id)
, notes                    text
, created_at               timestamptz not null default now()
, updated_at               timestamptz not null default now()
, sync_version             bigint not null default 0
, is_deleted               boolean not null default false
);

create index if not exists idx_meal_logs_user_id on meal_logs (user_id);

create index if not exists idx_meal_logs_updated_at on meal_logs (updated_at);

create index if not exists idx_meal_logs_user_date on meal_logs (user_id, logged_date);

comment on table meal_logs is
  'Meal logs (R-4-9). ingredients: [{name, quantity, unit}]; time is HH:MM optional; import_batch_id = legacy Calories/Nutrition import provenance.';
