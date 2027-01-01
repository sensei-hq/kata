set search_path to tracking, extensions;

create table if not exists meditation_sessions (
  id                       uuid primary key default gen_random_uuid()
, user_id                  uuid not null references auth.users (id) on delete cascade
, logged_at                timestamptz not null
, session_type             text check (session_type in ('timed', 'guided', 'breathing', 'body_scan', 'walking'))
, technique                text check (technique in ('box_breathing', '478_breathing', 'wim_hof', 'nadi_shodhana', 'custom', 'free_form', 'guided_audio'))
, duration                 interval
, media_ref_id             uuid references content.media_references (id)
, breathing_pattern        jsonb
, mood_before              integer check (mood_before between 1 and 5)
, mood_after               integer check (mood_after between 1 and 5)
, focus_quality            integer check (focus_quality between 1 and 5)
, context                  text check (context in ('morning', 'pre_workout', 'post_workout', 'evening', 'sleep_prep', 'other'))
, heart_rate_avg           integer
, heart_rate_min           integer
, ambient_sound            text check (ambient_sound in ('rain', 'ocean', 'white_noise', 'forest', 'silence', 'other'))
, notes                    text
, created_at               timestamptz not null default now()
, updated_at               timestamptz not null default now()
, sync_version             bigint not null default 0
, is_deleted               boolean not null default false
);

create index if not exists idx_meditation_sessions_user_id on meditation_sessions (user_id);

create index if not exists idx_meditation_sessions_updated_at on meditation_sessions (updated_at);

create index if not exists idx_meditation_sessions_user_date on meditation_sessions (user_id, logged_at);

comment on table meditation_sessions is
  'Meditation is a first-class tracking category (PRD §4.10). Guided audio uses the same media-reference model as workouts.';
