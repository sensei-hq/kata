-- Owner-only RLS (PRD §8.5): user plane — the owner sees and writes own rows.
alter table metadata.workout_aliases enable row level security;

drop policy if exists "workout_aliases_owner_all" on metadata.workout_aliases;
create policy "workout_aliases_owner_all" on metadata.workout_aliases
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
