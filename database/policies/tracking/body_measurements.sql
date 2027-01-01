-- Owner-only RLS (PRD §8.5): user plane — the owner sees and writes own rows.
alter table tracking.body_measurements enable row level security;

drop policy if exists "body_measurements_owner_all" on tracking.body_measurements;
create policy "body_measurements_owner_all" on tracking.body_measurements
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
