set search_path to content, extensions;

-- Denormalized weight export (DR-29): flattens the weights sync-doc
-- array into one row per weigh-in with the owner's email resolved.

create or replace view weights_export as
    select d.user_id
         , u.email                        as user_email
         , s ->> 'id'                     as weight_id
         , s ->> 'day'                    as day
         , (s ->> 'kg')::double precision as kg
         , (s ->> 'createdAt')::bigint    as created_at_ms
      from content.user_sync_docs d
      join auth.users             u
        on u.id = d.user_id
         , lateral jsonb_array_elements(d.doc -> 'data') s
     where d.doc_key                     = 'weights'
       and jsonb_typeof(d.doc -> 'data') = 'array';
