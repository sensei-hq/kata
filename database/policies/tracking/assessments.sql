-- Owner-only RLS (PRD §8.5): user plane — the owner sees and writes own rows.
alter table tracking.assessments enable row level security;

drop policy if exists "assessments_owner_all" on tracking.assessments;
create policy "assessments_owner_all" on tracking.assessments
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
