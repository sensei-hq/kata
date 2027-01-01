-- Catalog plane (DR-29): public read, submission-write (owner only).
alter table metadata.programs enable row level security;

drop policy if exists "programs_owner_all" on metadata.programs;
drop policy if exists "programs_public_read" on metadata.programs;
drop policy if exists "programs_owner_write" on metadata.programs;
create policy "programs_public_read" on metadata.programs
  for select
  using (true);
create policy "programs_owner_write" on metadata.programs
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
