-- Import staging only; no API-role access — dbd import connects as PG owner.
-- RLS enabled with no policies: anon/authenticated are denied;
-- service_role (BYPASSRLS) and direct PG connections still work.

alter table staging.calendars enable row level security;
