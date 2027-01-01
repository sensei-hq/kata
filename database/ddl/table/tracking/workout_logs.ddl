set search_path to tracking, extensions;

create table if not exists workout_logs (
  id                       uuid primary key default gen_random_uuid()
, user_id                  uuid not null references auth.users (id) on delete cascade
, workout_id               uuid references metadata.workouts (id)
, program_id               uuid references metadata.programs (id)
, training_plan_id         uuid references training_plans (id)
, calendar_id              uuid references metadata.calendars (id)
, logged_at                timestamptz not null
, completion_status        text not null default 'completed' check (completion_status in ('completed', 'partial', 'skipped'))
, duration                 interval
, energy_level             integer check (energy_level between 1 and 5)
, notes                    text
, ad_hoc_name              text
, heart_rate_avg           integer
, heart_rate_max           integer
, heart_rate_min           integer
, heart_rate_zones         jsonb
, heart_rate_samples       jsonb
, heart_rate_recovery      jsonb
, calories_active          real
, calories_total           real
, tracking_source          text check (tracking_source in ('manual', 'google_fit', 'apple_health'))
, import_batch_id          uuid references import_batches (id)
, created_at               timestamptz not null default now()
, updated_at               timestamptz not null default now()
, sync_version             bigint not null default 0
, is_deleted               boolean not null default false
, unique (user_id, logged_at, ad_hoc_name)
);

create index if not exists idx_workout_logs_user_id on workout_logs (user_id);

create index if not exists idx_workout_logs_updated_at on workout_logs (updated_at);

create index if not exists idx_workout_logs_user_date on workout_logs (user_id, logged_at);

create index if not exists idx_workout_logs_training_plan_id on workout_logs (training_plan_id);

create index if not exists idx_workout_logs_import_batch_id on workout_logs (import_batch_id);

comment on table workout_logs is
  'Session logs (R-4-6, R-4-7). workout_id null + ad_hoc_name = free-form activity; HR block from health platforms; import_batch_id = legacy/health import provenance (R-3-12).';
