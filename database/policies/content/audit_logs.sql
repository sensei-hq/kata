-- Kavach logger: the adapter writer inserts with the anon-key client
-- (no user JWT), so anon needs INSERT here and nowhere else. Log rows
-- carry no user_id (kavach payload), so reads are authenticated-wide
-- for now (single-household app; tighten when multi-tenant hosting
-- lands) plus service_role full access.
alter table content.audit_logs enable row level security;

drop policy if exists "audit_logs_anon_insert" on content.audit_logs;
create policy "audit_logs_anon_insert" on content.audit_logs
  for insert to anon
  with check (true);

drop policy if exists "audit_logs_owner_read" on content.audit_logs;
drop policy if exists "audit_logs_authenticated_read" on content.audit_logs;
create policy "audit_logs_authenticated_read" on content.audit_logs
  for select to authenticated
  using (true);

drop policy if exists "audit_logs_service_all" on content.audit_logs;
create policy "audit_logs_service_all" on content.audit_logs
  for all to service_role
  using (true)
  with check (true);
