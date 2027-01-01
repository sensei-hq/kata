set search_path to content, extensions;

-- Denormalized survey-answer export (DR-29/34): one row per answer
-- with the owner's email and the question/option natural keys.
-- Reimport resolves user by email, question/option by key;
-- (user_email, taken_date, question_key, option_key) is the key.

create or replace view surveys_export as
    select a.user_id
         , u.email                        as user_email
         , a.taken_date
         , q.question_key
         , o.option_key
         , a.answer_text
         , (extract(epoch from a.updated_at) * 1000)::bigint as updated_at_ms
      from content.survey_answers a
      join auth.users             u on u.id = a.user_id
      join metadata.survey_questions q on q.id = a.question_id
      join metadata.survey_options   o on o.id = a.option_id;
