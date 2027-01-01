set search_path to tracking, extensions;

create table if not exists progress_photos (
  id                       uuid primary key default gen_random_uuid()
, user_id                  uuid not null references auth.users (id) on delete cascade
, photo_date               date not null
, photo_url                text not null
, pose_type                text check (pose_type in ('front', 'side', 'back'))
, measurement_id           uuid references body_measurements (id)
, notes                    text
, created_at               timestamptz not null default now()
, updated_at               timestamptz not null default now()
, sync_version             bigint not null default 0
, is_deleted               boolean not null default false
);

create index if not exists idx_progress_photos_user_id on progress_photos (user_id);

create index if not exists idx_progress_photos_updated_at on progress_photos (updated_at);

comment on table progress_photos is
  'Progress photos, optionally linked to a same-day measurement entry (PRD §4.9).';
