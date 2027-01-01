-- Local-only profile mirror (SQLite/offline shape); no API-role access on the cloud project.
-- RLS enabled with no policies: anon/authenticated are denied;
-- service_role (BYPASSRLS) and direct PG connections still work.

alter table user_data.user_profile_local enable row level security;
