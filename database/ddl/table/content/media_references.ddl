set search_path to content, extensions;

create table if not exists media_references (
  id                       uuid primary key default gen_random_uuid()
, user_id                  uuid not null references auth.users (id) on delete cascade
, media_type               text not null check (media_type in ('local_file', 'streaming_url', 'cloud_url', 'site_embed', 'embedded'))
, file_path                text
, storage_device_id        uuid references storage_devices (id)
, file_size_bytes          bigint
, file_format              text
, url                      text
, platform                 text
, access_note              text
, title                    text
, duration                 interval
, thumbnail_url            text
, storage_url              text
, fetched_at               timestamptz
, created_at               timestamptz not null default now()
, updated_at               timestamptz not null default now()
, sync_version             bigint not null default 0
, is_deleted               boolean not null default false
);

create index if not exists idx_media_references_user_id on media_references (user_id);

create index if not exists idx_media_references_updated_at on media_references (updated_at);

create index if not exists idx_media_references_user_type on media_references (user_id, media_type);

comment on table media_references is
  'References to media the user owns — local paths or URLs, never the media itself (PRD §2.7, R-2-4).';
