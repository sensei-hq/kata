set search_path to tracking, extensions;

create table if not exists supplement_logs (
  id                       uuid primary key default gen_random_uuid()
, user_id                  uuid not null references auth.users (id) on delete cascade
, supplement_id            uuid not null references supplements (id)
, logged_date              date not null
, logged_time              text
, dose                     text
, notes                    text
, created_at               timestamptz not null default now()
, updated_at               timestamptz not null default now()
, sync_version             bigint not null default 0
, is_deleted               boolean not null default false
);

create index if not exists idx_supplement_logs_user_id on supplement_logs (user_id);

create index if not exists idx_supplement_logs_updated_at on supplement_logs (updated_at);

create index if not exists idx_supplement_logs_user_date on supplement_logs (user_id, logged_date);

comment on table supplement_logs is
  'Daily supplement checklist entries (PRD §4.8).';
