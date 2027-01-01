-- Owner-only RLS (PRD §8.5): user plane — the owner sees and writes own rows.
alter table content.media_timelines enable row level security;

drop policy if exists "media_timelines_owner_all" on content.media_timelines;
create policy "media_timelines_owner_all" on content.media_timelines
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
