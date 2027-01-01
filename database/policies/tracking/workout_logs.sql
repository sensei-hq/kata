-- Owner-only RLS (PRD §8.5): user plane — the owner sees and writes own rows.
alter table tracking.workout_logs enable row level security;

drop policy if exists "workout_logs_owner_all" on tracking.workout_logs;
create policy "workout_logs_owner_all" on tracking.workout_logs
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
