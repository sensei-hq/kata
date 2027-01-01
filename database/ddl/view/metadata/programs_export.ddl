set search_path to metadata, extensions;

-- Denormalized catalog export (DR-29): one flat row per program with the
-- owner's email resolved — user_email + program_name is the reimport
-- natural key. user_id is null for ownerless shared-catalog rows.

create or replace view programs_export as
    select p.user_id
         , u.email         as user_email
         , p.name          as program_name
         , p.description
         , p.duration_days
         , p.difficulty
         , p.program_type
         , p.source
         , p.created_at
         , p.updated_at
      from metadata.programs p
 left join auth.users        u
        on u.id = p.user_id;
