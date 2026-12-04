import { defineConfig } from 'drizzle-kit'

export default defineConfig({
  dialect: 'sqlite',
  schema: './src/server/schema.ts',
  out: './drizzle',
  tablesFilter: ['radio_station', 'radio_station_tag'],
  dbCredentials: {
    url: process.env.STATIONS_DB_PATH?.trim() || 'src/server/data/stations.sqlite',
  },
})
