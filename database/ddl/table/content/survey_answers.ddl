set search_path to content, extensions;

create table if not exists survey_answers (
  user_id                  uuid not null references auth.users (id) on delete cascade
, taken_date               date not null
, question_id              uuid not null references metadata.survey_questions (id) on delete cascade
, option_id                uuid not null references metadata.survey_options (id) on delete cascade
, answer_text              text
, created_at               timestamptz not null default now()
, updated_at               timestamptz not null default now()
, sync_version             bigint not null default 0
, is_deleted               boolean not null default false
, primary key (user_id, taken_date, question_id, option_id)
);

create index if not exists idx_survey_answers_user_date on survey_answers (user_id, taken_date);
create index if not exists idx_survey_answers_question_id on survey_answers (question_id);
create index if not exists idx_survey_answers_updated_at on survey_answers (updated_at);

comment on table survey_answers is
  'User survey answers (DR-34): keyed by user + date taken + question + option — surveys are repeatable, same-day retakes upsert, multi-select questions store one row per chosen option. Free-text answers (e.g. allergies) ride answer_text on their option row.';
