-- Catalog plane (DR-29): public read; writes via parent calendar owner.
alter table metadata.calendar_entries enable row level security;

drop policy if exists "calendar_entries_via_parent" on metadata.calendar_entries;
drop policy if exists "calendar_entries_public_read" on metadata.calendar_entries;
create policy "calendar_entries_public_read" on metadata.calendar_entries
  for select
  using (true);
create policy "calendar_entries_via_parent" on metadata.calendar_entries
  for all
  using (exists (select 1 from metadata.calendars c where c.id = calendar_entries.calendar_id and c.user_id = auth.uid()))
  with check (exists (select 1 from metadata.calendars c where c.id = calendar_entries.calendar_id and c.user_id = auth.uid()));
