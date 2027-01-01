set search_path to tracking, extensions;

create table if not exists assessment_results (
  id                       uuid primary key default gen_random_uuid()
, assessment_id            uuid not null references assessments (id)
, user_id                  uuid not null references auth.users (id) on delete cascade
, performed_date           date not null
, metrics                  jsonb not null default '[]'
, notes                    text
, created_at               timestamptz not null default now()
, updated_at               timestamptz not null default now()
, sync_version             bigint not null default 0
, is_deleted               boolean not null default false
);

create index if not exists idx_assessment_results_user_id on assessment_results (user_id);

create index if not exists idx_assessment_results_updated_at on assessment_results (updated_at);

create index if not exists idx_assessment_results_assessment_date on assessment_results (assessment_id, performed_date);

comment on table assessment_results is
  'One benchmark run: metrics [{metric, value, unit}] per date (PRD §4.6, R-4-8) — charts trends across dates.';
