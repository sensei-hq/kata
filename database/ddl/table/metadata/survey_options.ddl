set search_path to metadata, extensions;

create table if not exists survey_options (
  id                       uuid primary key default gen_random_uuid()
, user_id                  uuid not null references auth.users (id) on delete cascade
, question_id              uuid not null references survey_questions (id) on delete cascade
, option_key               text not null
, label                    text not null
, sort_order               integer not null default 0
, created_at               timestamptz not null default now()
, updated_at               timestamptz not null default now()
, sync_version             bigint not null default 0
, is_deleted               boolean not null default false
, unique (question_id, option_key)
);

create index if not exists idx_survey_options_user_id on survey_options (user_id);
create index if not exists idx_survey_options_question_id on survey_options (question_id);
create index if not exists idx_survey_options_updated_at on survey_options (updated_at);

comment on table survey_options is
  'Answer choices for metadata.survey_questions (DR-34): option_key is the stable machine value stored in answers, label is display text.';
