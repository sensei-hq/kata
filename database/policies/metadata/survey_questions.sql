-- Catalog plane (DR-29): public read, submission-write (owner only).
alter table metadata.survey_questions enable row level security;

drop policy if exists "survey_questions_owner_all" on metadata.survey_questions;
drop policy if exists "survey_questions_public_read" on metadata.survey_questions;
drop policy if exists "survey_questions_owner_write" on metadata.survey_questions;
create policy "survey_questions_public_read" on metadata.survey_questions
  for select
  using (true);
create policy "survey_questions_owner_write" on metadata.survey_questions
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
