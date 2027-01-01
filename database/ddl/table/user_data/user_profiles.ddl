set search_path to user_data, extensions;

create table if not exists user_profiles (
  id               uuid primary key default gen_random_uuid() references auth.users (id) on delete cascade
, display_name     text
, user_category    text not null default 'individual' check (user_category in ('individual', 'trainer'))
, avatar_url       text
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

comment on table user_profiles is
  'Account profile extending auth.users (PRD §8.2 D, R-10-6). id mirrors auth.users.id — FK intentionally omitted (auth schema is Supabase-managed, outside this project). DOB/gender/height/weight are consent-gated, local-only by default.';
