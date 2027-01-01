-- Owner-only RLS (PRD §8.5): user plane — the owner sees and writes own rows.
alter table tracking.import_batches enable row level security;

drop policy if exists "import_batches_owner_all" on tracking.import_batches;
create policy "import_batches_owner_all" on tracking.import_batches
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
