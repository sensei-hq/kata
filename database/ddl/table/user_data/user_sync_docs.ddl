set search_path to user_data, extensions;

create table if not exists user_sync_docs (
  id                uuid primary key default gen_random_uuid()
, user_id           uuid not null references auth.users (id) on delete cascade
, doc_key           text not null
, doc               jsonb not null
, client_updated_at timestamptz not null
, created_at        timestamptz not null default now()
, updated_at        timestamptz not null default now()
, sync_version      bigint not null default 0
, is_deleted        boolean not null default false
, constraint user_sync_docs_user_key_unique unique (user_id, doc_key)
);

create index if not exists idx_user_sync_docs_user_id on user_sync_docs (user_id);

comment on table user_sync_docs is
  'Per-user sync documents for the local-first PWA (profile, plan, sessions, weights, fit check-ins, exercise state). One row per (user, doc_key); doc is the IDB payload verbatim, client_updated_at drives last-writer-wins merge. Typed tracking tables remain the long-term reporting shape (DR-23).';
