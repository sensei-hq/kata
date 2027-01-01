set search_path to content, extensions;

-- Denormalized profile export (DR-29): user_email is the reimport key
-- (resolved to auth.users.id by the importer).

create or replace view profiles_export as
    select p.user_id
         , u.email            as user_email
         , p.display_name
         , p.user_category
         , p.gender
         , p.age_range
         , p.height_cm
         , p.weight_kg
         , p.measurement_unit
         , p.height_unit
         , p.weight_unit
         , p.avatar_url
         , p.created_at
         , p.updated_at
      from content.profiles p
 left join auth.users       u
        on u.id = p.user_id;
