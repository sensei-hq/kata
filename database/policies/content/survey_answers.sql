-- Owner-only RLS (PRD §8.5): survey answers belong to auth.uid().
alter table content.survey_answers enable row level security;

drop policy if exists "survey_answers_owner_all" on content.survey_answers;
create policy "survey_answers_owner_all" on content.survey_answers
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
