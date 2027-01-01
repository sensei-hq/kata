-- Catalog plane (DR-29): public read, submission-write (owner only).
alter table metadata.supporting_content enable row level security;

drop policy if exists "supporting_content_owner_all" on metadata.supporting_content;
drop policy if exists "supporting_content_public_read" on metadata.supporting_content;
drop policy if exists "supporting_content_owner_write" on metadata.supporting_content;
create policy "supporting_content_public_read" on metadata.supporting_content
  for select
  using (true);
create policy "supporting_content_owner_write" on metadata.supporting_content
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
