set search_path to content, extensions;

create table if not exists profiles (
  user_id                  uuid primary key references auth.users (id) on delete cascade
, display_name             text
, user_category            text not null default 'individual' check (user_category in ('individual', 'trainer'))
, avatar_url               text
, date_of_birth            date
, age_range                text check (age_range in ('18-24', '25-34', '35-44', '45-54', '55-64', '65+'))
, gender                   text check (gender in ('male', 'female', 'other', 'prefer_not_to_say'))
, height_cm                real
, weight_kg                real
, height_unit              text check (height_unit in ('cm', 'ft_in'))
, weight_unit              text check (weight_unit in ('kg', 'lbs'))
, measurement_unit         text check (measurement_unit in ('cm', 'inches'))
, created_at               timestamptz not null default now()
, updated_at               timestamptz not null default now()
, sync_version             bigint not null default 0
, is_deleted               boolean not null default false
);

comment on table content.profiles is
  'Account profiles — one row per auth user; user_id is the PK/FK (single-key pattern for 1:1 tables, DR-24/25). The single profiles table (former local-only singleton merged in). Consent-gated fields (DOB/gender/height/weight) sync only via explicit profile saves while signed in.';
