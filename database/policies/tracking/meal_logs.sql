-- Owner-only RLS (PRD §8.5): user plane — the owner sees and writes own rows.
alter table tracking.meal_logs enable row level security;

drop policy if exists "meal_logs_owner_all" on tracking.meal_logs;
create policy "meal_logs_owner_all" on tracking.meal_logs
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
