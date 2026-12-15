-- Replace partial unique index on (source, source_ref) with a standard unique constraint
-- so PostgREST / ON CONFLICT (source, source_ref) can upsert seeded foods idempotently.
-- Multiple rows with source_ref IS NULL remain allowed under standard SQL NULLS DISTINCT.

drop index if exists public.foods_source_ref_uidx;

alter table public.foods
  add constraint foods_source_source_ref_key unique (source, source_ref);
