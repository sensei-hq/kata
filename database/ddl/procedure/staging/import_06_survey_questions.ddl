set search_path to staging, extensions;

-- Promote staged survey questions into metadata.survey_questions.
-- Natural-key upsert on (user_id, question_key) with the
-- strictly-newer timestamp guard (see import_05_exercises).

create or replace procedure staging.import_06_survey_questions() language plpgsql as $$
begin
  insert into metadata.survey_questions (
    user_id, question_key, prompt, help_text, sort_order, is_multi,
    allow_text, created_at, updated_at, sync_version, is_deleted)
  select
    s.user_id, s.question_key, s.prompt, s.help_text, s.sort_order,
    s.is_multi, s.allow_text, s.created_at, s.updated_at, 0, false
  from staging.survey_questions s
  on conflict (user_id, question_key) do update set
    prompt = excluded.prompt,
    help_text = excluded.help_text,
    sort_order = excluded.sort_order,
    is_multi = excluded.is_multi,
    allow_text = excluded.allow_text,
    updated_at = excluded.updated_at,
    sync_version = metadata.survey_questions.sync_version + 1
  where excluded.updated_at > metadata.survey_questions.updated_at;
end;
$$;
