set search_path to tracking, extensions;

create table if not exists sleep_logs (
  id                       uuid primary key default gen_random_uuid()
, user_id                  uuid not null references auth.users (id) on delete cascade
, sleep_date               date not null
, total_duration           interval
, time_in_bed              interval
, sleep_stages             jsonb
, sleep_score              integer
, resting_heart_rate       integer
, source                   text check (source in ('manual', 'apple_health', 'google_fit'))
, source_device            text
, notes                    text
, created_at               timestamptz not null default now()
, updated_at               timestamptz not null default now()
, sync_version             bigint not null default 0
, is_deleted               boolean not null default false
);

create index if not exists idx_sleep_logs_user_id on sleep_logs (user_id);

create index if not exists idx_sleep_logs_updated_at on sleep_logs (updated_at);

create index if not exists idx_sleep_logs_user_date on sleep_logs (user_id, sleep_date);

comment on table sleep_logs is
  'Sleep logs; sleep_stages: {awake_min, light_min, deep_min, rem_min} (PRD §4, design/01 §2). Seeds from Apple Health / Google Takeout exports (R-3-9, R-3-10).';
