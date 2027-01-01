-- Owner-only RLS (PRD §8.5): user plane — the owner sees and writes own rows.
alter table tracking.deviation_logs enable row level security;

drop policy if exists "deviation_logs_owner_all" on tracking.deviation_logs;
create policy "deviation_logs_owner_all" on tracking.deviation_logs
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
