set search_path to tracking, extensions;

create table if not exists import_batches (
  id                       uuid primary key default gen_random_uuid()
, user_id                  uuid not null references auth.users (id) on delete cascade
, source_kind              text not null check (source_kind in ('folder', 'cloud_url', 'youtube', 'site', 'document', 'spreadsheet', 'csv', 'legacy_tracker', 'health_export', 'catalog', 'manual'))
, source_detail            jsonb
, file_name                text
, file_checksum            text
, started_at               timestamptz not null default now()
, finished_at              timestamptz
, status                   text not null default 'running' check (status in ('running', 'completed', 'failed'))
, counts                   jsonb not null default '{}'
, report                   jsonb
, created_at               timestamptz not null default now()
, updated_at               timestamptz not null default now()
, sync_version             bigint not null default 0
, is_deleted               boolean not null default false
);

create index if not exists idx_import_batches_user_id on import_batches (user_id);

create index if not exists idx_import_batches_updated_at on import_batches (updated_at);

create index if not exists idx_import_batches_user_checksum on import_batches (user_id, file_checksum);

comment on table import_batches is
  'Import provenance + idempotency: one row per import run, per-entity counts, report (R-3-13, PRD §3.12). Identical re-import (same source + checksum) is a no-op.';
