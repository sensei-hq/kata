set search_path to user_data, extensions;

create table if not exists user_profile_local (
  id               uuid primary key default gen_random_uuid()
, display_name     text
, date_of_birth    date
, age_range        text check (age_range in ('18-24', '25-34', '35-44', '45-54', '55-64', '65+'))
, gender           text check (gender in ('male', 'female', 'other', 'prefer_not_to_say'))
, height_cm        real
, weight_kg        real
, height_unit      text check (height_unit in ('cm', 'ft_in'))
, weight_unit      text check (weight_unit in ('kg', 'lbs'))
, measurement_unit text check (measurement_unit in ('cm', 'inches'))
, created_at       timestamptz not null default now()
, updated_at       timestamptz not null default now()
);

comment on table user_profile_local is
  'Local-only profile singleton — one row per app instance, never synced (PRD §8.2 D). Cloud sync of personal fields requires explicit consent (§8.5).';
