set search_path to content, extensions;

create table if not exists workout_media (
  id                       uuid primary key default gen_random_uuid()
, workout_id               uuid not null unique references metadata.workouts (id)
, media_ref_id             uuid not null references media_references (id)
, has_warmup               boolean not null default false
, warmup_start             interval
, warmup_end               interval
, has_cooldown             boolean not null default false
, cooldown_start           interval
, cooldown_end             interval
);

comment on table workout_media is
  'Video-based workout details — the played media ref + warmup/cooldown timestamp ranges (PRD §2.3). One media per workout (unique).';
