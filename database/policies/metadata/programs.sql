-- Owner-only RLS (PRD §8.5): user plane — the owner sees and writes own rows.
alter table metadata.programs enable row level security;

drop policy if exists "programs_owner_all" on metadata.programs;
create policy "programs_owner_all" on metadata.programs
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
