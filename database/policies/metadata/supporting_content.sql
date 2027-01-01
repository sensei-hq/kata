-- Owner-only RLS (PRD §8.5): user plane — the owner sees and writes own rows.
alter table metadata.supporting_content enable row level security;

drop policy if exists "supporting_content_owner_all" on metadata.supporting_content;
create policy "supporting_content_owner_all" on metadata.supporting_content
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
