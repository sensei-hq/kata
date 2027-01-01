set search_path to metadata, extensions;

-- Denormalized workout export (DR-29): (user_email, program_name,
-- workout_name) is the reimport natural key.

create or replace view workouts_export as
    select w.user_id
         , u.email             as user_email
         , p.name              as program_name
         , w.name              as workout_name
         , w.kind
         , w.duration
         , w.cooldown
         , w.sort_order
         , w.workout_type
         , w.intensity
         , w.calories_estimate
         , w.tags
         , w.created_at
         , w.updated_at
      from metadata.workouts w
      join metadata.programs p
        on p.id = w.program_id
 left join auth.users        u
        on u.id = w.user_id;
