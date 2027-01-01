-- Owner-only RLS (PRD §8.5): the profile row belongs to auth.uid().

alter table content.profiles enable row level security;

drop policy if exists "profiles_owner_all" on content.profiles;
create policy "profiles_owner_all" on content.profiles
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
