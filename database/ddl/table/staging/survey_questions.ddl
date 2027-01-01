set search_path to staging, extensions;

create table if not exists survey_questions (
  user_id                  uuid not null
, question_key             text not null
, prompt                   text not null
, help_text                text
, sort_order               integer not null default 0
, is_multi                 boolean not null default false
, allow_text               boolean not null default false
, created_at               timestamptz not null default now()
, updated_at               timestamptz not null default now()
);

comment on table staging.survey_questions is
  'Seed landing table for metadata.survey_questions. Natural key (user_id, question_key); staging.import_06_survey_questions() generates ids on promotion.';
