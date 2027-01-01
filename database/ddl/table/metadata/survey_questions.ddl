set search_path to metadata, extensions;

create table if not exists survey_questions (
  id                       uuid primary key default gen_random_uuid()
, user_id                  uuid not null references auth.users (id) on delete cascade
, question_key             text not null
, prompt                   text not null
, help_text                text
, sort_order               integer not null default 0
, is_multi                 boolean not null default false
, allow_text               boolean not null default false
, created_at               timestamptz not null default now()
, updated_at               timestamptz not null default now()
, sync_version             bigint not null default 0
, is_deleted               boolean not null default false
, unique (user_id, question_key)
);

create index if not exists idx_survey_questions_user_id on survey_questions (user_id);
create index if not exists idx_survey_questions_updated_at on survey_questions (updated_at);

comment on table survey_questions is
  'Shared survey definitions (DR-34): one question_key per prompt, e.g. activity_level/goal/diet_type. Contributor-owned catalog rows (public read, owner write). Answers live in content.survey_answers keyed by user + date.';
