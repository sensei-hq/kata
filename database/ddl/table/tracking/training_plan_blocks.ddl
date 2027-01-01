set search_path to tracking, extensions;

create table if not exists training_plan_blocks (
  id                       uuid primary key default gen_random_uuid()
, training_plan_id         uuid not null references training_plans (id)
, source_calendar_id       uuid not null references metadata.calendars (id)
, week_start               integer not null
, week_end                 integer not null
, sort_order               integer not null default 0
, notes                    text
, check (week_end >= week_start)
);

create index if not exists idx_training_plan_blocks_training_plan_id on training_plan_blocks (training_plan_id);

create index if not exists idx_training_plan_blocks_source_calendar_id on training_plan_blocks (source_calendar_id);

comment on table training_plan_blocks is
  'Composite plan assembly — ordered blocks pulling inclusive week ranges from any calendar (R-4-15, PRD §4.1). A single-program plan is one block by convention.';
