-- Owner-only RLS (PRD §8.5): user plane — the owner sees and writes own rows.
alter table tracking.meditation_sessions enable row level security;

drop policy if exists "meditation_sessions_owner_all" on tracking.meditation_sessions;
create policy "meditation_sessions_owner_all" on tracking.meditation_sessions
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
