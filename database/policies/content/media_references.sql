-- Owner-only RLS (PRD §8.5): user plane — the owner sees and writes own rows.
alter table content.media_references enable row level security;

drop policy if exists "media_references_owner_all" on content.media_references;
create policy "media_references_owner_all" on content.media_references
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
