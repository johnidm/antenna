import { index, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core'

export const radioStation = sqliteTable(
  'radio_station',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    nameLower: text('name_lower').notNull(),
    country: text('country'),
    countryCode: text('country_code'),
    language: text('language'),
    streamUrl: text('stream_url').unique(),
    homepageUrl: text('homepage_url'),
    logoUrl: text('logo_url'),
    tags: text('tags').notNull().default('[]'),
    deletedAt: text('deleted_at'),
  },
  (table) => [
    index('idx_radio_station_name_id').on(table.name, table.id),
    index('idx_radio_station_country_id').on(table.country, table.id),
    index('idx_radio_station_language').on(table.language),
    index('idx_radio_station_deleted_at').on(table.deletedAt),
  ],
)

export const radioStationTag = sqliteTable(
  'radio_station_tag',
  {
    tag: text('tag').notNull(),
    stationId: text('station_id').notNull(),
  },
  (table) => [primaryKey({ columns: [table.tag, table.stationId] })],
)
