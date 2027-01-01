-- Owner-only RLS (PRD §8.5): user plane — the owner sees and writes own rows.
alter table metadata.routines enable row level security;

drop policy if exists "routines_owner_all" on metadata.routines;
create policy "routines_owner_all" on metadata.routines
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
