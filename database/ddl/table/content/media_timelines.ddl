set search_path to content, extensions;

create table if not exists media_timelines (
  id                       uuid primary key default gen_random_uuid()
, user_id                  uuid not null references auth.users (id) on delete cascade
, media_ref_id             uuid not null references media_references (id)
, version                  integer not null default 1
, status                   text not null default 'auto' check (status in ('auto', 'user_corrected'))
, segments                 jsonb not null default '[]'
, model_id                 text
, analyzed_at              timestamptz
, created_at               timestamptz not null default now()
, updated_at               timestamptz not null default now()
, sync_version             bigint not null default 0
, is_deleted               boolean not null default false
);

create index if not exists idx_media_timelines_user_id on media_timelines (user_id);

create index if not exists idx_media_timelines_updated_at on media_timelines (updated_at);

create index if not exists idx_media_timelines_media_ref_id on media_timelines (media_ref_id);

comment on table media_timelines is
  'Per-video exercise-interval timelines reserved for future overlay stages (PRD §6.5, R-6-5). segments: [{start_sec, end_sec, exercise_ref, label, confidence, source, provenance}].';
