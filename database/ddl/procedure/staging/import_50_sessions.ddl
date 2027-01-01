set search_path to staging, extensions;

-- Promote staged sessions into tracking.workout_logs (+ sets). The user
-- resolves by email (auth.users), the workout by title within the user's
-- catalog; unknown workouts stay ad-hoc (title kept in ad_hoc_name).
-- Natural key (user_id, logged_at, ad_hoc_name) with the strictly-newer
-- timestamp guard. Sets are rebuilt per reimport (delete + insert) so
-- corrections to counts converge. Numbered 50: after catalog (05-40).

create or replace procedure staging.import_50_sessions() language plpgsql as $$
begin
  insert into tracking.workout_logs (
    user_id, workout_id, ad_hoc_name, logged_at, completion_status,
    duration, tracking_source, created_at, updated_at, sync_version, is_deleted)
  select
    u.id, w.id, stg.title, to_timestamp(stg.start_ts / 1000.0),
    case when stg.status = 'partial' then 'partial' else 'completed' end,
    case when coalesce(stg.elapsed_sec, 0) > 0 then make_interval(secs => stg.elapsed_sec) end,
    'manual',
    to_timestamp(stg.start_ts / 1000.0),
    to_timestamp(coalesce(stg.updated_at_ms, stg.start_ts) / 1000.0),
    0, false
  from staging.sessions stg
  join auth.users u on u.email = stg.user_email
  left join metadata.workouts w on w.user_id = u.id and w.name = stg.title
  on conflict (user_id, logged_at, ad_hoc_name) do update set
    workout_id = excluded.workout_id,
    completion_status = excluded.completion_status,
    duration = excluded.duration,
    updated_at = excluded.updated_at,
    sync_version = tracking.workout_logs.sync_version + 1
  where excluded.updated_at > tracking.workout_logs.updated_at;

  delete from tracking.workout_log_sets
  where workout_log_id in (
    select l.id from tracking.workout_logs l
    join auth.users u on u.id = l.user_id
    where u.email in (select distinct user_email from staging.sessions));

  insert into tracking.workout_log_sets (workout_log_id, exercise_id, set_number, reps)
  select
    l.id, e.id, gs.n, stg.actual_reps::text
  from staging.sessions stg
  join auth.users u on u.email = stg.user_email
  join tracking.workout_logs l
    on l.user_id = u.id
    and l.logged_at = to_timestamp(stg.start_ts / 1000.0)
    and l.ad_hoc_name = stg.title
  left join metadata.exercises e
    on e.user_id = u.id and lower(e.name) = lower(stg.title)
  cross join lateral generate_series(
    1,
    greatest(coalesce(stg.actual_sets, 0), case when coalesce(stg.actual_reps, 0) > 0 then 1 else 0 end)
  ) gs(n);
end;
$$;
