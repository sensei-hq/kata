-- Owner-only via parent routines (warmup/main/cooldown).

alter table metadata.workout_routines enable row level security;

drop policy if exists "workout_routines_via_parent" on metadata.workout_routines;
create policy "workout_routines_via_parent" on metadata.workout_routines
  for all
  using (exists (select 1 from metadata.routines r where r.id in (workout_routines.warmup_routine_id, workout_routines.main_routine_id, workout_routines.cooldown_routine_id) and r.user_id = auth.uid()))
  with check (exists (select 1 from metadata.routines r where r.id in (workout_routines.warmup_routine_id, workout_routines.main_routine_id, workout_routines.cooldown_routine_id) and r.user_id = auth.uid()));
