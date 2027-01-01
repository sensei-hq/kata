-- Owner-only RLS (PRD §8.5): user plane — the owner sees and writes own rows.
alter table tracking.breathing_patterns enable row level security;

drop policy if exists "breathing_patterns_owner_all" on tracking.breathing_patterns;
create policy "breathing_patterns_owner_all" on tracking.breathing_patterns
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
