set search_path to content, extensions;

-- Denormalized session export (DR-29): flattens the sessions sync-doc
-- array (content.user_sync_docs) into one row per logged session with
-- the owner's email resolved. Reimport groups rows by user_email and
-- rebuilds the doc; (user_email, session_id) is the stable key.

create or replace view sessions_export as
    select d.user_id
         , u.email                        as user_email
         , s ->> 'id'                     as session_id
         , s ->> 'day'                    as day
         , s ->> 'kind'                   as kind
         , s ->> 'title'                  as title
         , s ->> 'exerciseId'             as exercise_id
         , (s ->> 'actualSets')::integer  as actual_sets
         , (s ->> 'actualReps')::integer  as actual_reps
         , (s ->> 'plannedSets')::integer as planned_sets
         , (s ->> 'plannedReps')::integer as planned_reps
         , (s ->> 'targetReps')::integer  as target_reps
         , (s ->> 'elapsedSec')::integer  as elapsed_sec
         , s ->> 'status'                 as status
         , s ->> 'variant'                as variant
         , (s ->> 'startTs')::bigint      as start_ts
         , (s ->> 'updatedAt')::bigint    as updated_at_ms
      from content.user_sync_docs d
      join auth.users             u
        on u.id = d.user_id
         , lateral jsonb_array_elements(d.doc -> 'data') s
     where d.doc_key                     = 'sessions'
       and jsonb_typeof(d.doc -> 'data') = 'array';
