-- Owner-only RLS (PRD §8.5): user plane — the owner sees and writes own rows.
alter table tracking.supplement_logs enable row level security;

drop policy if exists "supplement_logs_owner_all" on tracking.supplement_logs;
create policy "supplement_logs_owner_all" on tracking.supplement_logs
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
