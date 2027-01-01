-- Owner-only RLS (PRD §8.5): user plane — the owner sees and writes own rows.
alter table metadata.workouts enable row level security;

drop policy if exists "workouts_owner_all" on metadata.workouts;
create policy "workouts_owner_all" on metadata.workouts
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
