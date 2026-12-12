import { beforeEach, describe, expect, it, vi } from 'vitest'

const { countStationsMock, getStationSlugsPageMock, listCountriesMock } = vi.hoisted(() => ({
  countStationsMock: vi.fn(),
  getStationSlugsPageMock: vi.fn(),
  listCountriesMock: vi.fn(),
}))

vi.mock('@/server/repositories/stations.server', () => ({
  countStations: countStationsMock,
  getStationSlugsPage: getStationSlugsPageMock,
  listCountries: listCountriesMock,
}))

import {
  handleCountriesSitemapRequest,
  handlePagesSitemapRequest,
  handleSitemapIndexRequest,
  handleStationsSitemapRequest,
  SITEMAP_CHUNK_SIZE,
} from '@/server/handlers/sitemap.server'

describe('sitemap handlers', () => {
  beforeEach(() => {
    countStationsMock.mockReset()
    getStationSlugsPageMock.mockReset()
  })

  describe('index', () => {
    it('lists the pages sitemap plus one station chunk per CHUNK_SIZE block', async () => {
      countStationsMock.mockResolvedValue(SITEMAP_CHUNK_SIZE * 2 + 1)

      const res = await handleSitemapIndexRequest()
      const xml = await res.text()

      expect(res.headers.get('content-type')).toBe('application/xml; charset=utf-8')
      expect(res.headers.get('cache-control')).toContain('s-maxage=86400')
      expect(xml).toContain('<sitemapindex')
      expect(xml).toContain('<loc>https://antenna.show/sitemap-pages.xml</loc>')
      // 20001 stations -> 3 chunks (pages 0, 1, 2)
      expect(xml).toContain('<loc>https://antenna.show/sitemap-stations.xml?page=0</loc>')
      expect(xml).toContain('<loc>https://antenna.show/sitemap-stations.xml?page=2</loc>')
      expect(xml).not.toContain('page=3')
    })

    it('always emits at least one station chunk even for an empty catalog', async () => {
      countStationsMock.mockResolvedValue(0)

      const xml = await (await handleSitemapIndexRequest()).text()

      expect(xml).toContain('<loc>https://antenna.show/sitemap-stations.xml?page=0</loc>')
      expect(xml).not.toContain('page=1')
    })
  })

  describe('countries', () => {
    it('lists only country pages with enough stations to be indexed', async () => {
      listCountriesMock.mockResolvedValue([
        { name: 'Brazil', code: 'BR', stationCount: 5 },
        { name: 'Tiny', code: 'TV', stationCount: 4 },
        { name: 'No Code', code: null, stationCount: 50 },
      ])

      const xml = await (await handleCountriesSitemapRequest()).text()

      expect(xml).toContain('<loc>https://antenna.show/countries/br</loc>')
      expect(xml.match(/<url>/g)).toHaveLength(1)
    })
  })

  describe('pages', () => {
    it('includes every static route with the home URL having no trailing slash', async () => {
      const xml = await handlePagesSitemapRequest().text()

      expect(xml).toContain('<loc>https://antenna.show</loc>')
      expect(xml).toContain('<loc>https://antenna.show/countries</loc>')
      expect(xml).toContain('<loc>https://antenna.show/globe</loc>')
      expect(xml).toContain('<loc>https://antenna.show/about</loc>')
      expect(xml).not.toContain('https://antenna.show//')
    })
  })

  describe('stations', () => {
    it('paginates by page param and emits one percent-encoded url per station slug', async () => {
      getStationSlugsPageMock.mockResolvedValue(['aaa', 'радио'])

      const res = await handleStationsSitemapRequest(
        new URL('https://antenna.show/sitemap-stations.xml?page=1'),
      )
      const xml = await res.text()

      expect(getStationSlugsPageMock).toHaveBeenCalledWith({
        limit: SITEMAP_CHUNK_SIZE,
        offset: SITEMAP_CHUNK_SIZE,
      })
      expect(xml).toContain('<loc>https://antenna.show/stations/aaa</loc>')
      expect(xml).toContain(
        '<loc>https://antenna.show/stations/%D1%80%D0%B0%D0%B4%D0%B8%D0%BE</loc>',
      )
    })

    it('falls back to page 0 for a missing or invalid page param', async () => {
      getStationSlugsPageMock.mockResolvedValue([])

      await handleStationsSitemapRequest(new URL('https://antenna.show/sitemap-stations.xml'))
      expect(getStationSlugsPageMock).toHaveBeenLastCalledWith({
        limit: SITEMAP_CHUNK_SIZE,
        offset: 0,
      })

      await handleStationsSitemapRequest(
        new URL('https://antenna.show/sitemap-stations.xml?page=-5'),
      )
      expect(getStationSlugsPageMock).toHaveBeenLastCalledWith({
        limit: SITEMAP_CHUNK_SIZE,
        offset: 0,
      })
    })
  })
})
