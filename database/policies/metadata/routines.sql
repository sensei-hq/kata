-- Catalog plane (DR-29): public read, submission-write (owner only).
alter table metadata.routines enable row level security;

drop policy if exists "routines_owner_all" on metadata.routines;
drop policy if exists "routines_public_read" on metadata.routines;
drop policy if exists "routines_owner_write" on metadata.routines;
create policy "routines_public_read" on metadata.routines
  for select
  using (true);
create policy "routines_owner_write" on metadata.routines
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
