set search_path to staging, extensions;

-- Promote staged weights into tracking.body_measurements. The user
-- resolves by email; upsert on (user_id, measured_date) with the
-- strictly-newer timestamp guard. Numbered 60 (after sessions, 50).

create or replace procedure staging.import_60_weights() language plpgsql as $$
begin
  insert into tracking.body_measurements (
    user_id, measured_date, weight, weight_unit, source,
    created_at, updated_at, sync_version, is_deleted)
  select
    u.id, stg.day::date, stg.kg, 'kg', 'manual',
    to_timestamp(stg.created_at_ms / 1000.0),
    to_timestamp(stg.created_at_ms / 1000.0),
    0, false
  from staging.weights stg
  join auth.users u on u.email = stg.user_email
  on conflict (user_id, measured_date) do update set
    weight = excluded.weight,
    weight_unit = excluded.weight_unit,
    source = excluded.source,
    updated_at = excluded.updated_at,
    sync_version = tracking.body_measurements.sync_version + 1
  where excluded.updated_at > tracking.body_measurements.updated_at;
end;
$$;
