-- Kata baseline schema — GENERATED from database/ddl (source of truth).
-- Regenerate: python3 supabase/assemble-migration.py
-- Durations are `interval` (DR-12 consolidation); app records keep
-- integer seconds and convert at the sync boundary.

create extension if not exists pgcrypto with schema extensions;
create extension if not exists "uuid-ossp" with schema extensions;
create extension if not exists vector with schema extensions;

create schema if not exists config;
create schema if not exists content;
create schema if not exists tracking;
create schema if not exists catalog;
create schema if not exists user_data;
create schema if not exists ai;
create schema if not exists staging;


-- ===== table/config/settings.ddl =====

set search_path to config, extensions;

create table if not exists settings (
  id            uuid primary key default gen_random_uuid()
, user_id       uuid
, key           varchar(200) not null
, value         jsonb not null default 'null'
, is_synced     boolean not null default false
, created_at    timestamptz not null default now()
, updated_at    timestamptz not null default now()
);

comment on table settings is
'Application settings. Global rows have user_id null; per-user rows are scoped by user_id.';


-- ===== table/content/programs.ddl =====

set search_path to content, extensions;

create table if not exists programs (
  id                 uuid primary key default gen_random_uuid()
, user_id            uuid not null
, name               text not null
, description        text
, duration_days      integer
, difficulty         text check (difficulty in ('beginner', 'intermediate', 'advanced', 'expert'))
, program_type       text
, source             text not null default 'user_created' check (source in ('commercial', 'user_created', 'catalog'))
, origin             jsonb
, cover_image_url    text
, tags               jsonb not null default '[]'
, coach              text
, equipment_needed   jsonb not null default '[]'
, catalog_program_id uuid
, created_at         timestamptz not null default now()
, updated_at         timestamptz not null default now()
, sync_version       bigint not null default 0
, is_deleted         boolean not null default false
);

create index if not exists idx_programs_user_id on programs (user_id);
create index if not exists idx_programs_updated_at on programs (updated_at);

comment on table programs is
  'Named fitness programs grouping workouts (PRD §2.2, R-2-1). origin = import provenance (kind + detail). catalog_program_id FK lands with the catalog schema (Phase 3).';


-- ===== table/content/routines.ddl =====

set search_path to content, extensions;

create table if not exists routines (
  id                     uuid primary key default gen_random_uuid()
, user_id                uuid not null
, name                   text not null
, description            text
, routine_type           text not null default 'custom' check (routine_type in ('warmup', 'main', 'cooldown', 'custom'))
, estimated_duration interval
, created_at             timestamptz not null default now()
, updated_at             timestamptz not null default now()
, sync_version           bigint not null default 0
, is_deleted             boolean not null default false
);

create index if not exists idx_routines_user_id on routines (user_id);
create index if not exists idx_routines_updated_at on routines (updated_at);

comment on table routines is
  'A reusable ordered sequence of exercises (PRD §2.5) — attachable to many workouts.';


-- ===== table/content/storage_devices.ddl =====

set search_path to content, extensions;

create table if not exists storage_devices (
  id            uuid primary key default gen_random_uuid()
, name          text not null
, device_type   text not null check (device_type in ('local', 'usb', 'network'))
, mount_path    text
, last_seen_at  timestamptz
);

comment on table storage_devices is
  'Registered storage devices (R-2-4, PRD §2.7). Local-only — never synced to the cloud.';


-- ===== table/staging/calendar_entries.ddl =====

set search_path to staging, extensions;

create table if not exists staging.calendar_entries (
  id             uuid primary key
, calendar_id    uuid not null
, week_number    integer not null
, day_of_week    integer not null check (day_of_week between 1 and 7)
, session_number integer not null default 1
, workout_id     uuid
, notes          text
);

comment on table staging.calendar_entries is
  'Seed landing table for content.calendar_entries. Loaded from import/dev/staging/calendar_entries.csv; promoted by staging.import_calendar_entries() (insert-only — child table, no timestamps to guard).';


-- ===== table/staging/calendars.ddl =====

set search_path to staging, extensions;

create table if not exists staging.calendars (
  id             uuid primary key
, user_id        uuid not null
, program_id     uuid not null
, name           text not null
, duration_weeks integer
, days_per_week  integer
, origin         text not null default 'builtin' check (origin in ('builtin', 'extracted', 'searched', 'hand', 'catalog'))
, created_at     timestamptz not null default now()
, updated_at     timestamptz not null default now()
);

comment on table staging.calendars is
  'Seed landing table for content.calendars. Loaded from import/dev/staging/calendars.csv; promoted by staging.import_calendars().';


-- ===== table/staging/programs.ddl =====

set search_path to staging, extensions;

create table if not exists staging.programs (
  id                 uuid primary key
, user_id            uuid not null
, name               text not null
, description        text
, duration_days      integer
, difficulty         text check (difficulty in ('beginner', 'intermediate', 'advanced', 'expert'))
, program_type       text
, source             text not null default 'commercial' check (source in ('commercial', 'user_created', 'catalog'))
, origin             jsonb
, cover_image_url    text
, tags               jsonb not null default '[]'
, coach              text
, equipment_needed   jsonb not null default '[]'
, catalog_program_id uuid
, created_at         timestamptz not null default now()
, updated_at         timestamptz not null default now()
);

comment on table staging.programs is
  'Seed landing table for content.programs (seeding via staging, database/README.md). Loaded from import/dev/staging/programs.csv; promoted by staging.import_programs().';


-- ===== table/staging/workouts.ddl =====

set search_path to staging, extensions;

create table if not exists staging.workouts (
  id                 uuid primary key
, user_id            uuid not null
, program_id         uuid not null
, name               text not null
, description        text
, duration   interval
, workout_type       text check (workout_type in ('strength', 'hiit', 'cardio', 'yoga', 'pilates', 'flexibility', 'recovery', 'combat', 'dance', 'balance', 'steps', 'other'))
, muscle_groups      jsonb not null default '[]'
, intensity          text check (intensity in ('low', 'moderate', 'high', 'extreme'))
, equipment_needed   jsonb not null default '[]'
, kind               text not null default 'video' check (kind in ('video', 'routine'))
, calories_estimate  integer
, cooldown   interval
, tags               jsonb not null default '[]'
, catalog_workout_id uuid
, sort_order         integer
, created_at         timestamptz not null default now()
, updated_at         timestamptz not null default now()
);

comment on table staging.workouts is
  'Seed landing table for content.workouts. Loaded from import/dev/staging/workouts.csv; promoted by staging.import_workouts().';


-- ===== table/tracking/assessments.ddl =====

set search_path to tracking, extensions;

create table if not exists assessments (
  id           uuid primary key default gen_random_uuid()
, user_id      uuid not null
, name         text not null
, notes        text
, created_at   timestamptz not null default now()
, updated_at   timestamptz not null default now()
, sync_version bigint not null default 0
, is_deleted   boolean not null default false
);

create index if not exists idx_assessments_user_id on assessments (user_id);
create index if not exists idx_assessments_updated_at on assessments (updated_at);

comment on table assessments is
  'Named benchmark/assessment tests, e.g. "Fit Test" (PRD §4.6, R-4-8; legacy Fit Test sheet).';


-- ===== table/tracking/breathing_patterns.ddl =====

set search_path to tracking, extensions;

create table if not exists breathing_patterns (
  id            uuid primary key default gen_random_uuid()
, user_id       uuid not null
, name          text not null
, inhale    interval not null
, hold_in   interval not null default interval '0 seconds'
, exhale    interval not null
, hold_out  interval not null default interval '0 seconds'
, rounds        integer not null default 0
, notes         text
, created_at    timestamptz not null default now()
, updated_at    timestamptz not null default now()
, sync_version  bigint not null default 0
, is_deleted    boolean not null default false
);

create index if not exists idx_breathing_patterns_user_id on breathing_patterns (user_id);
create index if not exists idx_breathing_patterns_updated_at on breathing_patterns (updated_at);

comment on table breathing_patterns is
  'User-defined custom breathing patterns; rounds 0 = continuous (PRD §4.10).';


-- ===== table/tracking/deviation_logs.ddl =====

set search_path to tracking, extensions;

create table if not exists deviation_logs (
  id              uuid primary key default gen_random_uuid()
, user_id         uuid not null
, logged_date     date not null
, description     text not null
, caloric_impact real
, notes           text
, created_at      timestamptz not null default now()
, updated_at      timestamptz not null default now()
, sync_version    bigint not null default 0
, is_deleted      boolean not null default false
);

create index if not exists idx_deviation_logs_user_id on deviation_logs (user_id);
create index if not exists idx_deviation_logs_updated_at on deviation_logs (updated_at);
create index if not exists idx_deviation_logs_user_date on deviation_logs (user_id, logged_date);

comment on table deviation_logs is
  'Quick cheat/deviation log with optional caloric impact (PRD §4.8).';


-- ===== table/tracking/import_batches.ddl =====

set search_path to tracking, extensions;

create table if not exists import_batches (
  id            uuid primary key default gen_random_uuid()
, user_id       uuid not null
, source_kind   text not null check (source_kind in ('folder', 'cloud_url', 'youtube', 'site', 'document', 'spreadsheet', 'csv', 'legacy_tracker', 'health_export', 'catalog', 'manual'))
, source_detail jsonb
, file_name     text
, file_checksum text
, started_at    timestamptz not null default now()
, finished_at   timestamptz
, status        text not null default 'running' check (status in ('running', 'completed', 'failed'))
, counts        jsonb not null default '{}'
, report        jsonb
, created_at    timestamptz not null default now()
, updated_at    timestamptz not null default now()
, sync_version  bigint not null default 0
, is_deleted    boolean not null default false
);

create index if not exists idx_import_batches_user_id on import_batches (user_id);
create index if not exists idx_import_batches_updated_at on import_batches (updated_at);
create index if not exists idx_import_batches_user_checksum on import_batches (user_id, file_checksum);

comment on table import_batches is
  'Import provenance + idempotency: one row per import run, per-entity counts, report (R-3-13, PRD §3.12). Identical re-import (same source + checksum) is a no-op.';


-- ===== table/tracking/nutrition_targets.ddl =====

set search_path to tracking, extensions;

create table if not exists nutrition_targets (
  id           uuid primary key default gen_random_uuid()
, user_id      uuid not null
, target_type  text not null check (target_type in ('cutting', 'bulking', 'maintenance'))
, protein_g    real
, fat_g        real
, carbs_g      real
, calories     real
, start_date   date not null
, end_date     date
, notes        text
, created_at   timestamptz not null default now()
, updated_at   timestamptz not null default now()
, sync_version bigint not null default 0
, is_deleted   boolean not null default false
);

create index if not exists idx_nutrition_targets_user_id on nutrition_targets (user_id);
create index if not exists idx_nutrition_targets_updated_at on nutrition_targets (updated_at);

comment on table nutrition_targets is
  'Daily macro goals with type and date range (PRD §4.8); seeds from tracker.json (PRD §2.11).';


-- ===== table/tracking/recipes.ddl =====

set search_path to tracking, extensions;

create table if not exists recipes (
  id                   uuid primary key default gen_random_uuid()
, user_id              uuid not null
, name                 text not null
, description          text
, ingredients          jsonb
, protein_per_serving  real
, fat_per_serving      real
, carbs_per_serving    real
, fiber_per_serving    real
, calories_per_serving real
, servings             integer
, prep_time    interval
, prep_notes           text
, tags                 jsonb not null default '[]'
, dietary_labels       jsonb not null default '[]'
, goal_alignment       text check (goal_alignment in ('cutting', 'bulking', 'maintenance', 'recomp'))
, source               text not null default 'personal' check (source in ('personal', 'catalog'))
, photo_url            text
, catalog_recipe_id    uuid
, created_at           timestamptz not null default now()
, updated_at           timestamptz not null default now()
, sync_version         bigint not null default 0
, is_deleted           boolean not null default false
);

create index if not exists idx_recipes_user_id on recipes (user_id);
create index if not exists idx_recipes_updated_at on recipes (updated_at);

comment on table recipes is
  'Reusable personal food/recipe library (R-4-9, PRD §4.8); seeds from the legacy Calories sheet (PRD §2.11). catalog_recipe_id FK lands with the catalog schema (Phase 3).';


-- ===== table/tracking/sleep_logs.ddl =====

set search_path to tracking, extensions;

create table if not exists sleep_logs (
  id                  uuid primary key default gen_random_uuid()
, user_id             uuid not null
, sleep_date          date not null
, total_duration  interval
, time_in_bed     interval
, sleep_stages        jsonb
, sleep_score         integer
, resting_heart_rate  integer
, source              text check (source in ('manual', 'apple_health', 'google_fit'))
, source_device       text
, notes               text
, created_at          timestamptz not null default now()
, updated_at          timestamptz not null default now()
, sync_version        bigint not null default 0
, is_deleted          boolean not null default false
);

create index if not exists idx_sleep_logs_user_id on sleep_logs (user_id);
create index if not exists idx_sleep_logs_updated_at on sleep_logs (updated_at);
create index if not exists idx_sleep_logs_user_date on sleep_logs (user_id, sleep_date);

comment on table sleep_logs is
  'Sleep logs; sleep_stages: {awake_min, light_min, deep_min, rem_min} (PRD §4, design/01 §2). Seeds from Apple Health / Google Takeout exports (R-3-9, R-3-10).';


-- ===== table/tracking/supplements.ddl =====

set search_path to tracking, extensions;

create table if not exists supplements (
  id              uuid primary key default gen_random_uuid()
, user_id         uuid not null
, name            text not null
, supplement_type text check (supplement_type in ('vitamin', 'mineral', 'protein', 'amino_acid', 'pre_workout', 'fat_burner', 'other'))
, default_dose    text
, frequency       text check (frequency in ('daily', 'twice_daily', 'pre_workout', 'post_workout', 'as_needed'))
, notes           text
, created_at      timestamptz not null default now()
, updated_at      timestamptz not null default now()
, sync_version    bigint not null default 0
, is_deleted      boolean not null default false
);

create index if not exists idx_supplements_user_id on supplements (user_id);
create index if not exists idx_supplements_updated_at on supplements (updated_at);

comment on table supplements is
  'User-defined supplement definitions (dose/frequency) for the daily checklist (PRD §4.8).';


-- ===== table/user_data/user_profile_local.ddl =====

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


-- ===== table/user_data/user_profiles.ddl =====

set search_path to user_data, extensions;

create table if not exists user_profiles (
  id               uuid primary key default gen_random_uuid()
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


-- ===== table/content/calendars.ddl =====

set search_path to content, extensions;

create table if not exists calendars (
  id             uuid primary key default gen_random_uuid()
, user_id        uuid not null
, program_id     uuid references programs (id)
, name           text not null
, duration_weeks integer
, days_per_week  integer
, origin         text not null default 'hand' check (origin in ('builtin', 'extracted', 'searched', 'hand', 'catalog'))
, created_at     timestamptz not null default now()
, updated_at     timestamptz not null default now()
, sync_version   bigint not null default 0
, is_deleted     boolean not null default false
);

create index if not exists idx_calendars_user_id on calendars (user_id);
create index if not exists idx_calendars_updated_at on calendars (updated_at);
create index if not exists idx_calendars_program_id on calendars (program_id);

comment on table calendars is
  'Day-by-day schedules: "what do I do today" (PRD §2.6). origin: builtin (shipped with program) | extracted (OCR/PDF) | searched (web) | hand (user-built) | catalog (adopted).';


-- ===== table/content/media_references.ddl =====

set search_path to content, extensions;

create table if not exists media_references (
  id                uuid primary key default gen_random_uuid()
, user_id           uuid not null
, media_type        text not null check (media_type in ('local_file', 'streaming_url', 'cloud_url', 'site_embed', 'embedded'))
, file_path         text
, storage_device_id uuid references storage_devices (id)
, file_size_bytes   bigint
, file_format       text
, url               text
, platform          text
, access_note       text
, title             text
, duration      interval
, thumbnail_url     text
, storage_url       text
, fetched_at        timestamptz
, created_at        timestamptz not null default now()
, updated_at        timestamptz not null default now()
, sync_version      bigint not null default 0
, is_deleted        boolean not null default false
);

create index if not exists idx_media_references_user_id on media_references (user_id);
create index if not exists idx_media_references_updated_at on media_references (updated_at);
create index if not exists idx_media_references_user_type on media_references (user_id, media_type);

comment on table media_references is
  'References to media the user owns — local paths or URLs, never the media itself (PRD §2.7, R-2-4).';


-- ===== table/content/workouts.ddl =====

set search_path to content, extensions;

create table if not exists workouts (
  id                 uuid primary key default gen_random_uuid()
, user_id            uuid not null
, program_id         uuid references programs (id)
, name               text not null
, description        text
, duration   interval
, workout_type       text check (workout_type in ('strength', 'hiit', 'cardio', 'yoga', 'pilates', 'flexibility', 'recovery', 'combat', 'dance', 'balance', 'steps', 'other'))
, muscle_groups      jsonb not null default '[]'
, intensity          text check (intensity in ('low', 'moderate', 'high', 'extreme'))
, equipment_needed   jsonb not null default '[]'
, kind               text not null default 'video' check (kind in ('video', 'routine'))
, calories_estimate  integer
, cooldown   interval
, tags               jsonb not null default '[]'
, catalog_workout_id uuid
, sort_order         integer
, created_at         timestamptz not null default now()
, updated_at         timestamptz not null default now()
, sync_version       bigint not null default 0
, is_deleted         boolean not null default false
);

create index if not exists idx_workouts_user_id on workouts (user_id);
create index if not exists idx_workouts_updated_at on workouts (updated_at);
create index if not exists idx_workouts_program_id on workouts (program_id);

comment on table workouts is
  'A single exercise session — the atomic unit (PRD §2.3, R-2-2). kind: video (one media ref) or routine (ordered exercises). catalog_workout_id FK lands with the catalog schema (Phase 3).';


-- ===== table/tracking/assessment_results.ddl =====

set search_path to tracking, extensions;

create table if not exists assessment_results (
  id             uuid primary key default gen_random_uuid()
, assessment_id  uuid not null references assessments (id)
, user_id        uuid not null
, performed_date date not null
, metrics        jsonb not null default '[]'
, notes          text
, created_at     timestamptz not null default now()
, updated_at     timestamptz not null default now()
, sync_version   bigint not null default 0
, is_deleted     boolean not null default false
);

create index if not exists idx_assessment_results_user_id on assessment_results (user_id);
create index if not exists idx_assessment_results_updated_at on assessment_results (updated_at);
create index if not exists idx_assessment_results_assessment_date on assessment_results (assessment_id, performed_date);

comment on table assessment_results is
  'One benchmark run: metrics [{metric, value, unit}] per date (PRD §4.6, R-4-8) — charts trends across dates.';


-- ===== table/tracking/body_measurements.ddl =====

set search_path to tracking, extensions;

create table if not exists body_measurements (
  id                     uuid primary key default gen_random_uuid()
, user_id                uuid not null
, measured_date          date not null
, weight                 real
, weight_unit            text check (weight_unit in ('kg', 'lbs'))
, body_fat_pct           real
, subcutaneous_fat_pct   real
, visceral_fat           real
, waist_cm              real
, hip_cm                 real
, chest_cm               real
, bicep_left_cm          real
, bicep_right_cm         real
, thigh_left_cm          real
, thigh_right_cm         real
, calf_left_cm           real
, calf_right_cm          real
, neck_cm                real
, bmi                    real
, metabolic_age          integer
, skeletal_muscle_pct    real
, fat_free_mass_kg       real
, bmr_kcal               real
, protein_pct            real
, muscle_mass_kg         real
, source                 text check (source in ('manual', 'smart_scale', 'apple_health', 'google_fit'))
, import_batch_id        uuid references import_batches (id)
, notes                  text
, created_at             timestamptz not null default now()
, updated_at             timestamptz not null default now()
, sync_version           bigint not null default 0
, is_deleted             boolean not null default false
);

create index if not exists idx_body_measurements_user_id on body_measurements (user_id);
create index if not exists idx_body_measurements_updated_at on body_measurements (updated_at);
create index if not exists idx_body_measurements_user_date on body_measurements (user_id, measured_date);

comment on table body_measurements is
  'Body metrics — every field nullable; partial entries allowed (R-4-10, PRD §4.9). Circumferences stored canonically in cm; display converts. Seeds from the legacy Measure sheet + health exports.';


-- ===== table/tracking/meal_logs.ddl =====

set search_path to tracking, extensions;

create table if not exists meal_logs (
  id              uuid primary key default gen_random_uuid()
, user_id         uuid not null
, logged_date     date not null
, meal_number     integer
, name            text not null
, ingredients     jsonb
, protein_g       real
, fat_g           real
, carbs_g         real
, fiber_g         real
, calories        real
, recipe_id       uuid references recipes (id)
, photo_url       text
, time            text
, import_batch_id uuid references import_batches (id)
, notes           text
, created_at      timestamptz not null default now()
, updated_at      timestamptz not null default now()
, sync_version    bigint not null default 0
, is_deleted      boolean not null default false
);

create index if not exists idx_meal_logs_user_id on meal_logs (user_id);
create index if not exists idx_meal_logs_updated_at on meal_logs (updated_at);
create index if not exists idx_meal_logs_user_date on meal_logs (user_id, logged_date);

comment on table meal_logs is
  'Meal logs (R-4-9). ingredients: [{name, quantity, unit}]; time is HH:MM optional; import_batch_id = legacy Calories/Nutrition import provenance.';


-- ===== table/tracking/supplement_logs.ddl =====

set search_path to tracking, extensions;

create table if not exists supplement_logs (
  id             uuid primary key default gen_random_uuid()
, user_id        uuid not null
, supplement_id  uuid not null references supplements (id)
, logged_date    date not null
, logged_time    text
, dose           text
, notes          text
, created_at     timestamptz not null default now()
, updated_at     timestamptz not null default now()
, sync_version   bigint not null default 0
, is_deleted     boolean not null default false
);

create index if not exists idx_supplement_logs_user_id on supplement_logs (user_id);
create index if not exists idx_supplement_logs_updated_at on supplement_logs (updated_at);
create index if not exists idx_supplement_logs_user_date on supplement_logs (user_id, logged_date);

comment on table supplement_logs is
  'Daily supplement checklist entries (PRD §4.8).';


-- ===== table/content/calendar_entries.ddl =====

set search_path to content, extensions;

create table if not exists calendar_entries (
  id             uuid primary key default gen_random_uuid()
, calendar_id    uuid not null references calendars (id)
, week_number    integer not null
, day_of_week    integer not null check (day_of_week between 1 and 7)
, session_number integer not null default 1
, workout_id     uuid references workouts (id)
, notes          text
);

create index if not exists idx_calendar_entries_calendar_id on calendar_entries (calendar_id);
create index if not exists idx_calendar_entries_workout_id on calendar_entries (workout_id);

comment on table calendar_entries is
  'Workouts mapped to week/day (1=Mon…7=Sun) with session ordering for multi-session days (legacy Sequence, PRD §2.6). workout_id null = rest day / notes-only entry.';


-- ===== table/content/exercises.ddl =====

set search_path to content, extensions;

create table if not exists exercises (
  id                  uuid primary key default gen_random_uuid()
, user_id             uuid not null
, name                text not null
, description         text
, exercise_type       text check (exercise_type in ('strength', 'cardio', 'stretch', 'mobility', 'balance', 'other'))
, muscle_groups       jsonb not null default '[]'
, equipment_needed    jsonb not null default '[]'
, default_sets        integer
, default_reps        integer
, default_duration interval
, default_rest_sec    integer
, media_ref_id        uuid references media_references (id)
, catalog_exercise_id uuid
, created_at          timestamptz not null default now()
, updated_at          timestamptz not null default now()
, sync_version        bigint not null default 0
, is_deleted          boolean not null default false
);

create index if not exists idx_exercises_user_id on exercises (user_id);
create index if not exists idx_exercises_updated_at on exercises (updated_at);

comment on table exercises is
  'A single movement, reusable across routines and workouts (PRD §2.4). Reps OR duration, not both. catalog_exercise_id FK lands with the catalog schema (Phase 3).';


-- ===== table/content/media_timelines.ddl =====

set search_path to content, extensions;

create table if not exists media_timelines (
  id           uuid primary key default gen_random_uuid()
, user_id      uuid not null
, media_ref_id uuid not null references media_references (id)
, version      integer not null default 1
, status       text not null default 'auto' check (status in ('auto', 'user_corrected'))
, segments     jsonb not null default '[]'
, model_id     text
, analyzed_at  timestamptz
, created_at   timestamptz not null default now()
, updated_at   timestamptz not null default now()
, sync_version bigint not null default 0
, is_deleted   boolean not null default false
);

create index if not exists idx_media_timelines_user_id on media_timelines (user_id);
create index if not exists idx_media_timelines_updated_at on media_timelines (updated_at);
create index if not exists idx_media_timelines_media_ref_id on media_timelines (media_ref_id);

comment on table media_timelines is
  'Per-video exercise-interval timelines reserved for future overlay stages (PRD §6.5, R-6-5). segments: [{start_sec, end_sec, exercise_ref, label, confidence, source, provenance}].';


-- ===== table/content/supporting_content.ddl =====

set search_path to content, extensions;

create table if not exists supporting_content (
  id           uuid primary key default gen_random_uuid()
, user_id      uuid not null
, program_id   uuid references programs (id)
, workout_id   uuid references workouts (id)
, title        text not null
, kind         text not null default 'other' check (kind in ('nutrition', 'guidelines', 'equipment', 'technique', 'other'))
, source       text not null default 'imported' check (source in ('imported', 'derived', 'user_written', 'catalog'))
, body         text
, media_ref_id uuid references media_references (id)
, derived_from jsonb
, created_at   timestamptz not null default now()
, updated_at   timestamptz not null default now()
, sync_version bigint not null default 0
, is_deleted   boolean not null default false
);

create index if not exists idx_supporting_content_user_id on supporting_content (user_id);
create index if not exists idx_supporting_content_updated_at on supporting_content (updated_at);
create index if not exists idx_supporting_content_program_id on supporting_content (program_id);

comment on table supporting_content is
  'Reading material linked to programs and/or workouts (PRD §2.8, R-2-5). derived_from = provenance JSON (media, timestamps, quotes) for transcript-derived docs.';


-- ===== table/content/workout_aliases.ddl =====

set search_path to content, extensions;

create table if not exists workout_aliases (
  id           uuid primary key default gen_random_uuid()
, user_id      uuid not null
, workout_id   uuid not null references workouts (id)
, alias        text not null
, source       text not null default 'user' check (source in ('user', 'import', 'catalog'))
, created_at   timestamptz not null default now()
, updated_at   timestamptz not null default now()
, sync_version bigint not null default 0
, is_deleted   boolean not null default false
);

create index if not exists idx_workout_aliases_user_id on workout_aliases (user_id);
create index if not exists idx_workout_aliases_updated_at on workout_aliases (updated_at);
create index if not exists idx_workout_aliases_workout_id on workout_aliases (workout_id);

comment on table workout_aliases is
  'Alternate names a workout is known by in legacy trackers/health exports (R-3-12). source: user (typed), import (learned from a confirmed link), catalog. Natural key (user_id, lower(alias)).';


-- ===== table/content/workout_media.ddl =====

set search_path to content, extensions;

create table if not exists workout_media (
  id                 uuid primary key default gen_random_uuid()
, workout_id         uuid not null unique references workouts (id)
, media_ref_id       uuid not null references media_references (id)
, has_warmup         boolean not null default false
, warmup_start   interval
, warmup_end     interval
, has_cooldown       boolean not null default false
, cooldown_start interval
, cooldown_end   interval
);

comment on table workout_media is
  'Video-based workout details — the played media ref + warmup/cooldown timestamp ranges (PRD §2.3). One media per workout (unique).';


-- ===== table/content/workout_routines.ddl =====

set search_path to content, extensions;

create table if not exists workout_routines (
  id                  uuid primary key default gen_random_uuid()
, workout_id          uuid not null unique references workouts (id)
, warmup_routine_id   uuid references routines (id)
, main_routine_id     uuid not null references routines (id)
, cooldown_routine_id uuid references routines (id)
);

comment on table workout_routines is
  'Routine-based workout details — warmup/main/cooldown routines stepped through like a playlist (PRD §2.3, §2.5).';


-- ===== table/tracking/meditation_sessions.ddl =====

set search_path to tracking, extensions;

create table if not exists meditation_sessions (
  id                uuid primary key default gen_random_uuid()
, user_id           uuid not null
, logged_at         timestamptz not null
, session_type      text check (session_type in ('timed', 'guided', 'breathing', 'body_scan', 'walking'))
, technique         text check (technique in ('box_breathing', '478_breathing', 'wim_hof', 'nadi_shodhana', 'custom', 'free_form', 'guided_audio'))
, duration  interval
, media_ref_id      uuid references content.media_references (id)
, breathing_pattern jsonb
, mood_before       integer check (mood_before between 1 and 5)
, mood_after        integer check (mood_after between 1 and 5)
, focus_quality     integer check (focus_quality between 1 and 5)
, context           text check (context in ('morning', 'pre_workout', 'post_workout', 'evening', 'sleep_prep', 'other'))
, heart_rate_avg    integer
, heart_rate_min    integer
, ambient_sound     text check (ambient_sound in ('rain', 'ocean', 'white_noise', 'forest', 'silence', 'other'))
, notes             text
, created_at        timestamptz not null default now()
, updated_at        timestamptz not null default now()
, sync_version      bigint not null default 0
, is_deleted        boolean not null default false
);

create index if not exists idx_meditation_sessions_user_id on meditation_sessions (user_id);
create index if not exists idx_meditation_sessions_updated_at on meditation_sessions (updated_at);
create index if not exists idx_meditation_sessions_user_date on meditation_sessions (user_id, logged_at);

comment on table meditation_sessions is
  'Meditation is a first-class tracking category (PRD §4.10). Guided audio uses the same media-reference model as workouts.';


-- ===== table/tracking/progress_photos.ddl =====

set search_path to tracking, extensions;

create table if not exists progress_photos (
  id             uuid primary key default gen_random_uuid()
, user_id        uuid not null
, photo_date     date not null
, photo_url      text not null
, pose_type      text check (pose_type in ('front', 'side', 'back'))
, measurement_id uuid references body_measurements (id)
, notes          text
, created_at     timestamptz not null default now()
, updated_at     timestamptz not null default now()
, sync_version   bigint not null default 0
, is_deleted     boolean not null default false
);

create index if not exists idx_progress_photos_user_id on progress_photos (user_id);
create index if not exists idx_progress_photos_updated_at on progress_photos (updated_at);

comment on table progress_photos is
  'Progress photos, optionally linked to a same-day measurement entry (PRD §4.9).';


-- ===== table/tracking/training_plans.ddl =====

set search_path to tracking, extensions;

create table if not exists training_plans (
  id           uuid primary key default gen_random_uuid()
, user_id      uuid not null
, name         text
, program_id   uuid references content.programs (id)
, calendar_id  uuid references content.calendars (id)
, kind         text not null default 'single' check (kind in ('single', 'composite'))
, start_date   date not null
, status       text not null default 'active' check (status in ('active', 'paused', 'completed', 'archived'))
, notes        text
, created_at   timestamptz not null default now()
, updated_at   timestamptz not null default now()
, sync_version bigint not null default 0
, is_deleted   boolean not null default false
);

create index if not exists idx_training_plans_user_id on training_plans (user_id);
create index if not exists idx_training_plans_updated_at on training_plans (updated_at);
create index if not exists idx_training_plans_user_status on training_plans (user_id, status);

comment on table training_plans is
  'Plan activation records — start date + status; one active per user, app-enforced (R-4-14, PRD §4.1). Named training_plans to avoid the subscription plans family (design/15). calendar_id null when composite (see training_plan_blocks).';


-- ===== table/content/routine_exercises.ddl =====

set search_path to content, extensions;

create table if not exists routine_exercises (
  id                   uuid primary key default gen_random_uuid()
, routine_id           uuid not null references routines (id)
, exercise_id          uuid not null references exercises (id)
, sort_order           integer not null default 0
, sets_override        integer
, reps_override        integer
, duration_override interval
, rest_override    interval
, notes                text
);

create index if not exists idx_routine_exercises_routine_id on routine_exercises (routine_id);
create index if not exists idx_routine_exercises_exercise_id on routine_exercises (exercise_id);

comment on table routine_exercises is
  'Ordered exercises within a routine, with per-routine overrides of sets/reps/duration/rest (PRD §2.5).';


-- ===== table/tracking/training_plan_blocks.ddl =====

set search_path to tracking, extensions;

create table if not exists training_plan_blocks (
  id                 uuid primary key default gen_random_uuid()
, training_plan_id   uuid not null references training_plans (id)
, source_calendar_id uuid not null references content.calendars (id)
, week_start         integer not null
, week_end           integer not null
, sort_order         integer not null default 0
, notes              text
, check (week_end >= week_start)
);

create index if not exists idx_training_plan_blocks_training_plan_id on training_plan_blocks (training_plan_id);
create index if not exists idx_training_plan_blocks_source_calendar_id on training_plan_blocks (source_calendar_id);

comment on table training_plan_blocks is
  'Composite plan assembly — ordered blocks pulling inclusive week ranges from any calendar (R-4-15, PRD §4.1). A single-program plan is one block by convention.';


-- ===== table/tracking/workout_logs.ddl =====

set search_path to tracking, extensions;

create table if not exists workout_logs (
  id                  uuid primary key default gen_random_uuid()
, user_id             uuid not null
, workout_id          uuid references content.workouts (id)
, program_id          uuid references content.programs (id)
, training_plan_id    uuid references training_plans (id)
, calendar_id         uuid references content.calendars (id)
, logged_at           timestamptz not null
, completion_status   text not null default 'completed' check (completion_status in ('completed', 'partial', 'skipped'))
, duration    interval
, energy_level        integer check (energy_level between 1 and 5)
, notes               text
, ad_hoc_name         text
, heart_rate_avg      integer
, heart_rate_max      integer
, heart_rate_min      integer
, heart_rate_zones    jsonb
, heart_rate_samples  jsonb
, heart_rate_recovery jsonb
, calories_active     real
, calories_total     real
, tracking_source     text check (tracking_source in ('manual', 'google_fit', 'apple_health'))
, import_batch_id     uuid references import_batches (id)
, created_at          timestamptz not null default now()
, updated_at          timestamptz not null default now()
, sync_version        bigint not null default 0
, is_deleted          boolean not null default false
);

create index if not exists idx_workout_logs_user_id on workout_logs (user_id);
create index if not exists idx_workout_logs_updated_at on workout_logs (updated_at);
create index if not exists idx_workout_logs_user_date on workout_logs (user_id, logged_at);
create index if not exists idx_workout_logs_training_plan_id on workout_logs (training_plan_id);
create index if not exists idx_workout_logs_import_batch_id on workout_logs (import_batch_id);

comment on table workout_logs is
  'Session logs (R-4-6, R-4-7). workout_id null + ad_hoc_name = free-form activity; HR block from health platforms; import_batch_id = legacy/health import provenance (R-3-12).';


-- ===== table/tracking/workout_log_sets.ddl =====

set search_path to tracking, extensions;

create table if not exists workout_log_sets (
  id              uuid primary key default gen_random_uuid()
, workout_log_id  uuid not null references workout_logs (id)
, exercise_id     uuid references content.exercises (id)
, set_number      integer not null
, reps            text
, weight          real
, weight_unit     text check (weight_unit in ('kg', 'lbs'))
, weight_type     text check (weight_type in ('bodyweight', 'dumbbell', 'kettlebell', 'barbell', 'cable', 'machine', 'band', 'other'))
, planned_weight  real
, duration    interval
, rest       interval
, notes           text
);

create index if not exists idx_workout_log_sets_workout_log_id on workout_log_sets (workout_log_id);
create index if not exists idx_workout_log_sets_exercise_id on workout_log_sets (exercise_id);

comment on table workout_log_sets is
  'Per-exercise sets (R-4-6). reps is text — legacy values are ranges/fuzzy (6-8, Max-2, Submax; R-3-12 normalization) and are app-parsed for sums.';


-- ===== procedure/staging/import_calendar_entries.ddl =====

set search_path to staging, extensions;

-- Promote staged seed calendar entries into content.calendar_entries.
-- Insert-only: a child table with no timestamps to guard — existing rows are
-- never overwritten (database/README.md — seeding via staging).

create or replace procedure staging.import_calendar_entries() language plpgsql as $$
begin
  insert into content.calendar_entries (
    id, calendar_id, week_number, day_of_week, session_number, workout_id, notes)
  select
    s.id, s.calendar_id, s.week_number, s.day_of_week, s.session_number,
    s.workout_id, s.notes
  from staging.calendar_entries s
  on conflict (id) do nothing;
end;
$$;


-- ===== procedure/staging/import_calendars.ddl =====

set search_path to staging, extensions;

-- Promote staged seed calendars into content.calendars with a timestamp guard
-- (see staging.import_programs for the guard's semantics).

create or replace procedure staging.import_calendars() language plpgsql as $$
begin
  insert into content.calendars (
    id, user_id, program_id, name, duration_weeks, days_per_week, origin,
    created_at, updated_at, sync_version, is_deleted)
  select
    s.id, s.user_id, s.program_id, s.name, s.duration_weeks, s.days_per_week,
    s.origin, s.created_at, s.updated_at, 0, false
  from staging.calendars s
  on conflict (id) do nothing;

  update content.calendars c set
    program_id = s.program_id, name = s.name, duration_weeks = s.duration_weeks,
    days_per_week = s.days_per_week, origin = s.origin, updated_at = s.updated_at,
    sync_version = c.sync_version + 1
  from staging.calendars s
  where c.id = s.id
    and s.updated_at > c.updated_at;
end;
$$;


-- ===== procedure/staging/import_programs.ddl =====

set search_path to staging, extensions;

-- Promote staged seed programs into content.programs with a timestamp guard:
-- inserts missing rows carrying the fixture's own timestamps; updates a live
-- row only when the staged row is newer, so rows the app has touched since
-- (updated_at bumped) are never overwritten (database/README.md — seeding
-- via staging).

create or replace procedure staging.import_programs() language plpgsql as $$
begin
  insert into content.programs (
    id, user_id, name, description, duration_days, difficulty, program_type,
    source, origin, cover_image_url, tags, coach, equipment_needed,
    catalog_program_id, created_at, updated_at, sync_version, is_deleted)
  select
    s.id, s.user_id, s.name, s.description, s.duration_days, s.difficulty,
    s.program_type, s.source, s.origin, s.cover_image_url, s.tags, s.coach,
    s.equipment_needed, s.catalog_program_id, s.created_at, s.updated_at, 0, false
  from staging.programs s
  on conflict (id) do nothing;

  update content.programs c set
    name = s.name, description = s.description, duration_days = s.duration_days,
    difficulty = s.difficulty, program_type = s.program_type, source = s.source,
    origin = s.origin, cover_image_url = s.cover_image_url, tags = s.tags,
    coach = s.coach, equipment_needed = s.equipment_needed,
    catalog_program_id = s.catalog_program_id, updated_at = s.updated_at,
    sync_version = c.sync_version + 1
  from staging.programs s
  where c.id = s.id
    and s.updated_at > c.updated_at;
end;
$$;


-- ===== procedure/staging/import_workouts.ddl =====

set search_path to staging, extensions;

-- Promote staged seed workouts into content.workouts with a timestamp guard
-- (see staging.import_programs for the guard's semantics).

create or replace procedure staging.import_workouts() language plpgsql as $$
begin
  insert into content.workouts (
    id, user_id, program_id, name, description, duration, workout_type,
    muscle_groups, intensity, equipment_needed, kind, calories_estimate,
    cooldown, tags, catalog_workout_id, sort_order,
    created_at, updated_at, sync_version, is_deleted)
  select
    s.id, s.user_id, s.program_id, s.name, s.description, s.duration,
    s.workout_type, s.muscle_groups, s.intensity, s.equipment_needed, s.kind,
    s.calories_estimate, s.cooldown, s.tags, s.catalog_workout_id,
    s.sort_order, s.created_at, s.updated_at, 0, false
  from staging.workouts s
  on conflict (id) do nothing;

  update content.workouts c set
    program_id = s.program_id, name = s.name, description = s.description,
    duration = s.duration, workout_type = s.workout_type,
    muscle_groups = s.muscle_groups, intensity = s.intensity,
    equipment_needed = s.equipment_needed, kind = s.kind,
    calories_estimate = s.calories_estimate, cooldown = s.cooldown,
    tags = s.tags, catalog_workout_id = s.catalog_workout_id,
    sort_order = s.sort_order, updated_at = s.updated_at,
    sync_version = c.sync_version + 1
  from staging.workouts s
  where c.id = s.id
    and s.updated_at > c.updated_at;
end;
$$;


-- ===== policies/config/settings.sql =====

-- Settings RLS (PRD §8.5): global rows (user_id null) are readable by everyone;
-- per-user rows are owner-only. Writes are owner-only (global rows via service role).

alter table config.settings enable row level security;

drop policy if exists "settings_select" on config.settings;
create policy "settings_select" on config.settings
  for select
  using (user_id is null or user_id = auth.uid());

drop policy if exists "settings_owner_write" on config.settings;
create policy "settings_owner_write" on config.settings
  for insert
  with check (user_id = auth.uid());

drop policy if exists "settings_owner_update" on config.settings;
create policy "settings_owner_update" on config.settings
  for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());


-- ===== policies/content/calendars.sql =====

-- Owner-only RLS (PRD §8.5): user plane — the owner sees and writes own rows.
alter table content.calendars enable row level security;

drop policy if exists "calendars_owner_all" on content.calendars;
create policy "calendars_owner_all" on content.calendars
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());


-- ===== policies/content/exercises.sql =====

-- Owner-only RLS (PRD §8.5): user plane — the owner sees and writes own rows.
alter table content.exercises enable row level security;

drop policy if exists "exercises_owner_all" on content.exercises;
create policy "exercises_owner_all" on content.exercises
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());


-- ===== policies/content/media_references.sql =====

-- Owner-only RLS (PRD §8.5): user plane — the owner sees and writes own rows.
alter table content.media_references enable row level security;

drop policy if exists "media_references_owner_all" on content.media_references;
create policy "media_references_owner_all" on content.media_references
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());


-- ===== policies/content/media_timelines.sql =====

-- Owner-only RLS (PRD §8.5): user plane — the owner sees and writes own rows.
alter table content.media_timelines enable row level security;

drop policy if exists "media_timelines_owner_all" on content.media_timelines;
create policy "media_timelines_owner_all" on content.media_timelines
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());


-- ===== policies/content/programs.sql =====

-- Owner-only RLS (PRD §8.5): user plane — the owner sees and writes own rows.
alter table content.programs enable row level security;

drop policy if exists "programs_owner_all" on content.programs;
create policy "programs_owner_all" on content.programs
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());


-- ===== policies/content/routines.sql =====

-- Owner-only RLS (PRD §8.5): user plane — the owner sees and writes own rows.
alter table content.routines enable row level security;

drop policy if exists "routines_owner_all" on content.routines;
create policy "routines_owner_all" on content.routines
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());


-- ===== policies/content/supporting_content.sql =====

-- Owner-only RLS (PRD §8.5): user plane — the owner sees and writes own rows.
alter table content.supporting_content enable row level security;

drop policy if exists "supporting_content_owner_all" on content.supporting_content;
create policy "supporting_content_owner_all" on content.supporting_content
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());


-- ===== policies/content/workout_aliases.sql =====

-- Owner-only RLS (PRD §8.5): user plane — the owner sees and writes own rows.
alter table content.workout_aliases enable row level security;

drop policy if exists "workout_aliases_owner_all" on content.workout_aliases;
create policy "workout_aliases_owner_all" on content.workout_aliases
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());


-- ===== policies/content/workouts.sql =====

-- Owner-only RLS (PRD §8.5): user plane — the owner sees and writes own rows.
alter table content.workouts enable row level security;

drop policy if exists "workouts_owner_all" on content.workouts;
create policy "workouts_owner_all" on content.workouts
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());


-- ===== policies/tracking/assessment_results.sql =====

-- Owner-only RLS (PRD §8.5): user plane — the owner sees and writes own rows.
alter table tracking.assessment_results enable row level security;

drop policy if exists "assessment_results_owner_all" on tracking.assessment_results;
create policy "assessment_results_owner_all" on tracking.assessment_results
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());


-- ===== policies/tracking/assessments.sql =====

-- Owner-only RLS (PRD §8.5): user plane — the owner sees and writes own rows.
alter table tracking.assessments enable row level security;

drop policy if exists "assessments_owner_all" on tracking.assessments;
create policy "assessments_owner_all" on tracking.assessments
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());


-- ===== policies/tracking/body_measurements.sql =====

-- Owner-only RLS (PRD §8.5): user plane — the owner sees and writes own rows.
alter table tracking.body_measurements enable row level security;

drop policy if exists "body_measurements_owner_all" on tracking.body_measurements;
create policy "body_measurements_owner_all" on tracking.body_measurements
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());


-- ===== policies/tracking/breathing_patterns.sql =====

-- Owner-only RLS (PRD §8.5): user plane — the owner sees and writes own rows.
alter table tracking.breathing_patterns enable row level security;

drop policy if exists "breathing_patterns_owner_all" on tracking.breathing_patterns;
create policy "breathing_patterns_owner_all" on tracking.breathing_patterns
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());


-- ===== policies/tracking/deviation_logs.sql =====

-- Owner-only RLS (PRD §8.5): user plane — the owner sees and writes own rows.
alter table tracking.deviation_logs enable row level security;

drop policy if exists "deviation_logs_owner_all" on tracking.deviation_logs;
create policy "deviation_logs_owner_all" on tracking.deviation_logs
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());


-- ===== policies/tracking/import_batches.sql =====

-- Owner-only RLS (PRD §8.5): user plane — the owner sees and writes own rows.
alter table tracking.import_batches enable row level security;

drop policy if exists "import_batches_owner_all" on tracking.import_batches;
create policy "import_batches_owner_all" on tracking.import_batches
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());


-- ===== policies/tracking/meal_logs.sql =====

-- Owner-only RLS (PRD §8.5): user plane — the owner sees and writes own rows.
alter table tracking.meal_logs enable row level security;

drop policy if exists "meal_logs_owner_all" on tracking.meal_logs;
create policy "meal_logs_owner_all" on tracking.meal_logs
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());


-- ===== policies/tracking/meditation_sessions.sql =====

-- Owner-only RLS (PRD §8.5): user plane — the owner sees and writes own rows.
alter table tracking.meditation_sessions enable row level security;

drop policy if exists "meditation_sessions_owner_all" on tracking.meditation_sessions;
create policy "meditation_sessions_owner_all" on tracking.meditation_sessions
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());


-- ===== policies/tracking/nutrition_targets.sql =====

-- Owner-only RLS (PRD §8.5): user plane — the owner sees and writes own rows.
alter table tracking.nutrition_targets enable row level security;

drop policy if exists "nutrition_targets_owner_all" on tracking.nutrition_targets;
create policy "nutrition_targets_owner_all" on tracking.nutrition_targets
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());


-- ===== policies/tracking/progress_photos.sql =====

-- Owner-only RLS (PRD §8.5): user plane — the owner sees and writes own rows.
alter table tracking.progress_photos enable row level security;

drop policy if exists "progress_photos_owner_all" on tracking.progress_photos;
create policy "progress_photos_owner_all" on tracking.progress_photos
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());


-- ===== policies/tracking/recipes.sql =====

-- Owner-only RLS (PRD §8.5): user plane — the owner sees and writes own rows.
alter table tracking.recipes enable row level security;

drop policy if exists "recipes_owner_all" on tracking.recipes;
create policy "recipes_owner_all" on tracking.recipes
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());


-- ===== policies/tracking/sleep_logs.sql =====

-- Owner-only RLS (PRD §8.5): user plane — the owner sees and writes own rows.
alter table tracking.sleep_logs enable row level security;

drop policy if exists "sleep_logs_owner_all" on tracking.sleep_logs;
create policy "sleep_logs_owner_all" on tracking.sleep_logs
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());


-- ===== policies/tracking/supplement_logs.sql =====

-- Owner-only RLS (PRD §8.5): user plane — the owner sees and writes own rows.
alter table tracking.supplement_logs enable row level security;

drop policy if exists "supplement_logs_owner_all" on tracking.supplement_logs;
create policy "supplement_logs_owner_all" on tracking.supplement_logs
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());


-- ===== policies/tracking/supplements.sql =====

-- Owner-only RLS (PRD §8.5): user plane — the owner sees and writes own rows.
alter table tracking.supplements enable row level security;

drop policy if exists "supplements_owner_all" on tracking.supplements;
create policy "supplements_owner_all" on tracking.supplements
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());


-- ===== policies/tracking/training_plans.sql =====

-- Owner-only RLS (PRD §8.5): user plane — the owner sees and writes own rows.
alter table tracking.training_plans enable row level security;

drop policy if exists "training_plans_owner_all" on tracking.training_plans;
create policy "training_plans_owner_all" on tracking.training_plans
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());


-- ===== policies/tracking/workout_logs.sql =====

-- Owner-only RLS (PRD §8.5): user plane — the owner sees and writes own rows.
alter table tracking.workout_logs enable row level security;

drop policy if exists "workout_logs_owner_all" on tracking.workout_logs;
create policy "workout_logs_owner_all" on tracking.workout_logs
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());


-- ===== policies/user_data/user_profiles.sql =====

-- Owner-only RLS (PRD §8.5): the profile row — id mirrors auth.users.id
-- (FK intentionally omitted; auth schema is Supabase-managed).

alter table user_data.user_profiles enable row level security;

drop policy if exists "user_profiles_owner_all" on user_data.user_profiles;
create policy "user_profiles_owner_all" on user_data.user_profiles
  for all
  using (id = auth.uid())
  with check (id = auth.uid());


-- ===== storage: chibi/anim assets (pulled on first use, cached) =====
insert into storage.buckets (id, name, public)
values ('chibi-assets', 'chibi-assets', true)
on conflict (id) do nothing;

create policy "chibi-assets public read"
on storage.objects for select
to public
using (bucket_id = 'chibi-assets');
