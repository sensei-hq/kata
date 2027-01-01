set search_path to config, extensions;

create table if not exists settings (
  id                       uuid primary key default gen_random_uuid()
, user_id                  uuid references auth.users (id) on delete cascade
, key                      varchar(200) not null
, value                    jsonb not null default 'null'
, is_synced                boolean not null default false
, created_at               timestamptz not null default now()
, updated_at               timestamptz not null default now()
);

comment on table settings is
'Application settings. Global rows have user_id null; per-user rows are scoped by user_id.';
