-- Owner-only RLS (PRD §8.5): user plane — the owner sees and writes own rows.
alter table tracking.nutrition_targets enable row level security;

drop policy if exists "nutrition_targets_owner_all" on tracking.nutrition_targets;
create policy "nutrition_targets_owner_all" on tracking.nutrition_targets
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
