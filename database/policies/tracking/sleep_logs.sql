-- Owner-only RLS (PRD §8.5): user plane — the owner sees and writes own rows.
alter table tracking.sleep_logs enable row level security;

drop policy if exists "sleep_logs_owner_all" on tracking.sleep_logs;
create policy "sleep_logs_owner_all" on tracking.sleep_logs
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
