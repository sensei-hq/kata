-- Catalog plane (DR-29): public read, submission-write (owner only).
alter table metadata.survey_options enable row level security;

drop policy if exists "survey_options_owner_all" on metadata.survey_options;
drop policy if exists "survey_options_public_read" on metadata.survey_options;
drop policy if exists "survey_options_owner_write" on metadata.survey_options;
create policy "survey_options_public_read" on metadata.survey_options
  for select
  using (true);
create policy "survey_options_owner_write" on metadata.survey_options
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
