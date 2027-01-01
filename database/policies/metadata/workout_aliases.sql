-- Catalog plane (DR-29): public read, submission-write (owner only).
alter table metadata.workout_aliases enable row level security;

drop policy if exists "workout_aliases_owner_all" on metadata.workout_aliases;
drop policy if exists "workout_aliases_public_read" on metadata.workout_aliases;
drop policy if exists "workout_aliases_owner_write" on metadata.workout_aliases;
create policy "workout_aliases_public_read" on metadata.workout_aliases
  for select
  using (true);
create policy "workout_aliases_owner_write" on metadata.workout_aliases
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
