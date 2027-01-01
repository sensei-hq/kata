-- Catalog plane (DR-29): public read; writes via parent routine owner.
alter table metadata.routine_exercises enable row level security;

drop policy if exists "routine_exercises_via_parent" on metadata.routine_exercises;
drop policy if exists "routine_exercises_public_read" on metadata.routine_exercises;
create policy "routine_exercises_public_read" on metadata.routine_exercises
  for select
  using (true);
create policy "routine_exercises_via_parent" on metadata.routine_exercises
  for all
  using (exists (select 1 from metadata.routines r where r.id = routine_exercises.routine_id and r.user_id = auth.uid()))
  with check (exists (select 1 from metadata.routines r where r.id = routine_exercises.routine_id and r.user_id = auth.uid()));
