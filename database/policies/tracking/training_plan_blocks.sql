-- Owner-only via parent training_plans (no user_id of its own).

alter table tracking.training_plan_blocks enable row level security;

drop policy if exists "training_plan_blocks_via_parent" on tracking.training_plan_blocks;
create policy "training_plan_blocks_via_parent" on tracking.training_plan_blocks
  for all
  using (exists (select 1 from tracking.training_plans p where p.id = training_plan_blocks.training_plan_id and p.user_id = auth.uid()))
  with check (exists (select 1 from tracking.training_plans p where p.id = training_plan_blocks.training_plan_id and p.user_id = auth.uid()));
