-- Owner-only RLS (PRD §8.5): user plane — the owner sees and writes own rows.
alter table tracking.recipes enable row level security;

drop policy if exists "recipes_owner_all" on tracking.recipes;
create policy "recipes_owner_all" on tracking.recipes
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
