set search_path to content, extensions;

create table if not exists user_sync_docs (
  user_id                  uuid not null references auth.users (id) on delete cascade
, doc_key                  text not null
, doc                      jsonb not null
, client_updated_at        timestamptz not null
, created_at               timestamptz not null default now()
, updated_at               timestamptz not null default now()
, sync_version             bigint not null default 0
, is_deleted               boolean not null default false
, primary key (user_id, doc_key)
);

comment on table content.user_sync_docs is
  'Per-user sync documents for the local-first PWA (profile, plan, sessions, weights, fit check-ins, exercise state). Composite PK (user_id, doc_key) — single-key pattern, no surrogate (DR-23/25); doc is the IDB payload verbatim, client_updated_at drives last-writer-wins merge. Typed tracking tables remain the long-term reporting shape.';
