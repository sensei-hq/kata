-- Owner-only RLS (PRD §8.5): user plane — the owner sees and writes own rows.
alter table tracking.supplements enable row level security;

drop policy if exists "supplements_owner_all" on tracking.supplements;
create policy "supplements_owner_all" on tracking.supplements
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
