-- Adds the human-readable `slug` column used by /stations/<slug> URLs.
--
-- SQLite cannot add a NOT NULL column to existing rows without a default, and
-- slugs need Unicode-aware slugification that SQL cannot express. So this
-- migration only adds the column (empty for existing rows). Run
-- `pnpm db:backfill-slugs` right after `pnpm db:migrate` (same STATIONS_DB_PATH
-- copy): it fills every row and creates the `idx_radio_station_slug` unique
-- index recorded in snapshot.json.
ALTER TABLE `radio_station` ADD `slug` text NOT NULL DEFAULT '';
