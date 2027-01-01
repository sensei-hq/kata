set search_path to tracking, extensions;

create table if not exists assessments (
  id                       uuid primary key default gen_random_uuid()
, user_id                  uuid not null references auth.users (id) on delete cascade
, name                     text not null
, notes                    text
, created_at               timestamptz not null default now()
, updated_at               timestamptz not null default now()
, sync_version             bigint not null default 0
, is_deleted               boolean not null default false
);

create index if not exists idx_assessments_user_id on assessments (user_id);

create index if not exists idx_assessments_updated_at on assessments (updated_at);

comment on table assessments is
  'Named benchmark/assessment tests, e.g. "Fit Test" (PRD §4.6, R-4-8; legacy Fit Test sheet).';
