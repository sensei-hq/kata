-- Catalog plane (DR-29): public read, submission-write (owner only).
alter table metadata.workouts enable row level security;

drop policy if exists "workouts_owner_all" on metadata.workouts;
drop policy if exists "workouts_public_read" on metadata.workouts;
drop policy if exists "workouts_owner_write" on metadata.workouts;
create policy "workouts_public_read" on metadata.workouts
  for select
  using (true);
create policy "workouts_owner_write" on metadata.workouts
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
