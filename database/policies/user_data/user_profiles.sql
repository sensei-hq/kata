-- Owner-only RLS (PRD §8.5): the profile row belongs to auth.uid().

alter table user_data.user_profiles enable row level security;

drop policy if exists "user_profiles_owner_all" on user_data.user_profiles;
create policy "user_profiles_owner_all" on user_data.user_profiles
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
