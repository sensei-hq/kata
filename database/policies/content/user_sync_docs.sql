-- Owner-only RLS: sync docs are private per user (id mirrors auth.users.id
-- via user_id = auth.uid()).

alter table content.user_sync_docs enable row level security;

drop policy if exists "user_sync_docs_owner_all" on content.user_sync_docs;
create policy "user_sync_docs_owner_all" on content.user_sync_docs
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
