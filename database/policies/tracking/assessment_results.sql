-- Owner-only RLS (PRD §8.5): user plane — the owner sees and writes own rows.
alter table tracking.assessment_results enable row level security;

drop policy if exists "assessment_results_owner_all" on tracking.assessment_results;
create policy "assessment_results_owner_all" on tracking.assessment_results
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
