-- Settings RLS (PRD §8.5): global rows (user_id null) are readable by everyone;
-- per-user rows are owner-only. Writes are owner-only (global rows via service role).

alter table config.settings enable row level security;

drop policy if exists "settings_select" on config.settings;
create policy "settings_select" on config.settings
  for select
  using (user_id is null or user_id = auth.uid());

drop policy if exists "settings_owner_write" on config.settings;
create policy "settings_owner_write" on config.settings
  for insert
  with check (user_id = auth.uid());

drop policy if exists "settings_owner_update" on config.settings;
create policy "settings_owner_update" on config.settings
  for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
