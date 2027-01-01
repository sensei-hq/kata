-- Owner-only RLS (PRD §8.5): user plane — the owner sees and writes own rows.
alter table tracking.progress_photos enable row level security;

drop policy if exists "progress_photos_owner_all" on tracking.progress_photos;
create policy "progress_photos_owner_all" on tracking.progress_photos
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
