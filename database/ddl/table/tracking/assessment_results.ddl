set search_path to tracking, extensions;

create table if not exists assessment_results (
  id                       uuid primary key default gen_random_uuid()
, assessment_id            uuid not null references assessments (id)
, user_id                  uuid not null references auth.users (id) on delete cascade
, performed_date           date not null
, pushup_reps              integer
, squat_reps               integer
, crunch_reps              integer
, burpee_reps              integer
, plank_sec                integer
, dead_hang_sec            integer
, mile_sec                 integer
, sit_reach_cm             real
, resting_hr               integer
, metrics                  jsonb not null default '[]'
, notes                    text
, created_at               timestamptz not null default now()
, updated_at               timestamptz not null default now()
, sync_version             bigint not null default 0
, is_deleted               boolean not null default false
, unique (user_id, assessment_id, performed_date)
);

create index if not exists idx_assessment_results_user_id on assessment_results (user_id);

create index if not exists idx_assessment_results_updated_at on assessment_results (updated_at);

create index if not exists idx_assessment_results_assessment_date on assessment_results (assessment_id, performed_date);

comment on table assessment_results is
  'One benchmark run per user+assessment+date (DR-34): fixed performance columns for the Fit Test battery (reps/holds/mile/sit-reach/resting HR) — scale and tape metrics live in body_measurements. metrics jsonb retained for ad-hoc extensions only. Charts trends across dates (PRD §4.6, R-4-8).';
