set search_path to tracking, extensions;

create table if not exists body_measurements (
  id                       uuid primary key default gen_random_uuid()
, user_id                  uuid not null references auth.users (id) on delete cascade
, measured_date            date not null
, weight                   real
, weight_unit              text check (weight_unit in ('kg', 'lbs'))
, body_fat_pct             real
, subcutaneous_fat_pct     real
, visceral_fat             real
, waist_cm                 real
, hip_cm                   real
, chest_cm                 real
, bicep_left_cm            real
, bicep_right_cm           real
, thigh_left_cm            real
, thigh_right_cm           real
, calf_left_cm             real
, calf_right_cm            real
, neck_cm                  real
, bmi                      real
, metabolic_age            integer
, skeletal_muscle_pct      real
, fat_free_mass_kg         real
, bmr_kcal                 real
, protein_pct              real
, muscle_mass_kg           real
, source                   text check (source in ('manual', 'smart_scale', 'apple_health', 'google_fit'))
, import_batch_id          uuid references import_batches (id)
, notes                    text
, created_at               timestamptz not null default now()
, updated_at               timestamptz not null default now()
, sync_version             bigint not null default 0
, is_deleted               boolean not null default false
, unique (user_id, measured_date)
);

create index if not exists idx_body_measurements_user_id on body_measurements (user_id);

create index if not exists idx_body_measurements_updated_at on body_measurements (updated_at);

create index if not exists idx_body_measurements_user_date on body_measurements (user_id, measured_date);

comment on table body_measurements is
  'Body metrics — every field nullable; partial entries allowed (R-4-10, PRD §4.9). Circumferences stored canonically in cm; display converts. Seeds from the legacy Measure sheet + health exports.';
