set search_path to content, extensions;

create table if not exists storage_devices (
  id                       uuid primary key default gen_random_uuid()
, name                     text not null
, device_type              text not null check (device_type in ('local', 'usb', 'network'))
, mount_path               text
, last_seen_at             timestamptz
);

comment on table storage_devices is
  'Registered storage devices (R-2-4, PRD §2.7). Local-only — never synced to the cloud.';
