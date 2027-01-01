set search_path to staging, extensions;

create table if not exists weights (
  user_email               text not null
, weight_id                text not null
, day                      text
, kg                       double precision
, created_at_ms            bigint
);

comment on table staging.weights is
  'Landing for weights_export CSVs (DR-29 user-data import). The user resolves by email at promotion (staging.import_60_weights); upsert on (user_id, measured_date).';
