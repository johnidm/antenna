import { defineConfig } from 'drizzle-kit'

export default defineConfig({
  dialect: 'sqlite',
  schema: './src/server/schema.server.ts',
  out: './drizzle',
  tablesFilter: ['radio_station'],
  dbCredentials: {
    url: process.env.STATIONS_DB_PATH?.trim() || 'src/server/data/stations.sqlite',
  },
})
