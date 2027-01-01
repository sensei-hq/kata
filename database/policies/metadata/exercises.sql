-- Catalog plane (DR-29): public read, submission-write (owner only).
alter table metadata.exercises enable row level security;

drop policy if exists "exercises_owner_all" on metadata.exercises;
drop policy if exists "exercises_public_read" on metadata.exercises;
drop policy if exists "exercises_owner_write" on metadata.exercises;
create policy "exercises_public_read" on metadata.exercises
  for select
  using (true);
create policy "exercises_owner_write" on metadata.exercises
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
