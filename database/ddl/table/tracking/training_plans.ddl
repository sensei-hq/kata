set search_path to tracking, extensions;

create table if not exists training_plans (
  id                       uuid primary key default gen_random_uuid()
, user_id                  uuid not null references auth.users (id) on delete cascade
, name                     text
, program_id               uuid references metadata.programs (id)
, calendar_id              uuid references metadata.calendars (id)
, kind                     text not null default 'single' check (kind in ('single', 'composite'))
, start_date               date not null
, status                   text not null default 'active' check (status in ('active', 'paused', 'completed', 'archived'))
, notes                    text
, created_at               timestamptz not null default now()
, updated_at               timestamptz not null default now()
, sync_version             bigint not null default 0
, is_deleted               boolean not null default false
);

create index if not exists idx_training_plans_user_id on training_plans (user_id);

create index if not exists idx_training_plans_updated_at on training_plans (updated_at);

create index if not exists idx_training_plans_user_status on training_plans (user_id, status);

comment on table training_plans is
  'Plan activation records — start date + status; one active per user, app-enforced (R-4-14, PRD §4.1). Named training_plans to avoid the subscription plans family (design/15). calendar_id null when composite (see training_plan_blocks).';
