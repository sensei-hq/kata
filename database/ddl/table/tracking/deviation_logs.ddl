set search_path to tracking, extensions;

create table if not exists deviation_logs (
  id                       uuid primary key default gen_random_uuid()
, user_id                  uuid not null references auth.users (id) on delete cascade
, logged_date              date not null
, description              text not null
, caloric_impact           real
, notes                    text
, created_at               timestamptz not null default now()
, updated_at               timestamptz not null default now()
, sync_version             bigint not null default 0
, is_deleted               boolean not null default false
);

create index if not exists idx_deviation_logs_user_id on deviation_logs (user_id);

create index if not exists idx_deviation_logs_updated_at on deviation_logs (updated_at);

create index if not exists idx_deviation_logs_user_date on deviation_logs (user_id, logged_date);

comment on table deviation_logs is
  'Quick cheat/deviation log with optional caloric impact (PRD §4.8).';
