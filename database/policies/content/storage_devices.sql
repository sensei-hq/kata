-- Local-only device registry (never synced); no API-role access — service role / direct PG only.
-- RLS enabled with no policies: anon/authenticated are denied;
-- service_role (BYPASSRLS) and direct PG connections still work.

alter table content.storage_devices enable row level security;
