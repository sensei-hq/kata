-- Catalog plane (DR-29): public read, submission-write (owner only).
alter table metadata.calendars enable row level security;

drop policy if exists "calendars_owner_all" on metadata.calendars;
drop policy if exists "calendars_public_read" on metadata.calendars;
drop policy if exists "calendars_owner_write" on metadata.calendars;
create policy "calendars_public_read" on metadata.calendars
  for select
  using (true);
create policy "calendars_owner_write" on metadata.calendars
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
