-- Owner-only RLS (PRD §8.5): the profile row — id mirrors auth.users.id
-- (FK intentionally omitted; auth schema is Supabase-managed).

alter table user_data.user_profiles enable row level security;

drop policy if exists "user_profiles_owner_all" on user_data.user_profiles;
create policy "user_profiles_owner_all" on user_data.user_profiles
  for all
  using (id = auth.uid())
  with check (id = auth.uid());
