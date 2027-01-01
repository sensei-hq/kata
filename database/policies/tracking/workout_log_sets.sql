-- Owner-only via parent workout_logs (no user_id of its own).

alter table tracking.workout_log_sets enable row level security;

drop policy if exists "workout_log_sets_via_parent" on tracking.workout_log_sets;
create policy "workout_log_sets_via_parent" on tracking.workout_log_sets
  for all
  using (exists (select 1 from tracking.workout_logs w where w.id = workout_log_sets.workout_log_id and w.user_id = auth.uid()))
  with check (exists (select 1 from tracking.workout_logs w where w.id = workout_log_sets.workout_log_id and w.user_id = auth.uid()));
