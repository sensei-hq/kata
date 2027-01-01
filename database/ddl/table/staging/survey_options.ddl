set search_path to staging, extensions;

create table if not exists survey_options (
  user_id                  uuid not null
, question_key             text not null
, option_key               text not null
, label                    text not null
, sort_order               integer not null default 0
, created_at               timestamptz not null default now()
, updated_at               timestamptz not null default now()
);

comment on table staging.survey_options is
  'Seed landing table for metadata.survey_options. Natural key (user_id, question_key, option_key); staging.import_07_survey_options() resolves question_id by key.';
