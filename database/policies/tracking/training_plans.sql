-- Owner-only RLS (PRD §8.5): user plane — the owner sees and writes own rows.
alter table tracking.training_plans enable row level security;

drop policy if exists "training_plans_owner_all" on tracking.training_plans;
create policy "training_plans_owner_all" on tracking.training_plans
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
