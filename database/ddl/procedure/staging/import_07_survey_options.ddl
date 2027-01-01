set search_path to staging, extensions;

-- Promote staged survey options into metadata.survey_options.
-- Resolves question_id by (user_id, question_key); upserts on
-- (question_id, option_key) with the strictly-newer guard.
-- Runs after import_06 (numbered 07).

create or replace procedure staging.import_07_survey_options() language plpgsql as $$
begin
  insert into metadata.survey_options (
    user_id, question_id, option_key, label, sort_order,
    created_at, updated_at, sync_version, is_deleted)
  select
    s.user_id, q.id, s.option_key, s.label, s.sort_order,
    s.created_at, s.updated_at, 0, false
  from staging.survey_options s
  join metadata.survey_questions q
    on q.user_id = s.user_id
   and q.question_key = s.question_key
  on conflict (question_id, option_key) do update set
    label = excluded.label,
    sort_order = excluded.sort_order,
    updated_at = excluded.updated_at,
    sync_version = metadata.survey_options.sync_version + 1
  where excluded.updated_at > metadata.survey_options.updated_at;
end;
$$;
