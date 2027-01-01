-- Owner-only RLS (PRD §8.5): user plane — the owner sees and writes own rows.
alter table content.exercises enable row level security;

drop policy if exists "exercises_owner_all" on content.exercises;
create policy "exercises_owner_all" on content.exercises
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
