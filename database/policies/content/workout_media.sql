-- Owner-only via parent workouts (no user_id of its own).

alter table content.workout_media enable row level security;

drop policy if exists "workout_media_via_parent" on content.workout_media;
create policy "workout_media_via_parent" on content.workout_media
  for all
  using (exists (select 1 from metadata.workouts w where w.id = workout_media.workout_id and w.user_id = auth.uid()))
  with check (exists (select 1 from metadata.workouts w where w.id = workout_media.workout_id and w.user_id = auth.uid()));
