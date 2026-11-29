-- Enable pg_trgm extension for indexed case-insensitive substring search (ILIKE '%query%')
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Trigram GIN index on station name so Prisma `contains` + `mode: 'insensitive'` avoids Seq Scan
CREATE INDEX IF NOT EXISTS "radio_station_name_trgm_idx"
  ON "radio_station" USING GIN ("name" gin_trgm_ops);
