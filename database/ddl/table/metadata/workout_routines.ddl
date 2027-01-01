set search_path to metadata, extensions;

create table if not exists workout_routines (
  id                       uuid primary key default gen_random_uuid()
, workout_id               uuid not null unique references workouts (id)
, warmup_routine_id        uuid references routines (id)
, main_routine_id          uuid not null references routines (id)
, cooldown_routine_id      uuid references routines (id)
);

comment on table workout_routines is
  'Routine-based workout details — warmup/main/cooldown routines stepped through like a playlist (PRD §2.3, §2.5).';
