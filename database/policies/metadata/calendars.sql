-- Owner-only RLS (PRD §8.5): user plane — the owner sees and writes own rows.
alter table metadata.calendars enable row level security;

drop policy if exists "calendars_owner_all" on metadata.calendars;
create policy "calendars_owner_all" on metadata.calendars
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
