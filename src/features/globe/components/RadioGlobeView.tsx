import { useNavigate } from '@tanstack/react-router'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  buildGlobeCatalog,
  filterGlobeCountriesByRegion,
  type GlobeCountry,
  type GlobeRegionId,
  getGlobeRegion,
} from '@/domain/geo'
import { UI_PAGE_SIZE } from '@/domain/pagination'
import type { CountrySummary, Station } from '@/domain/station'
import { type GlobeCameraTarget, GlobeCanvas } from '@/features/globe/components/GlobeCanvas'
import { GlobeInspector } from '@/features/globe/components/GlobeInspector'
import { RegionBar } from '@/features/globe/components/RegionBar'
import { usePlayer } from '@/features/player/PlayerContext'
import { fetchStations } from '@/functions/stations.functions'
import { useUserCountry } from '@/hooks/useUserCountry'

const STATION_SEARCH_DEBOUNCE_MS = 280

type RadioGlobeViewProps = {
  countries: CountrySummary[]
  initialCountryParam?: string
  initialRegionParam?: Exclude<GlobeRegionId, 'all'>
}

function pickWeightedRandomCountry(pool: readonly GlobeCountry[]): GlobeCountry | null {
  if (pool.length === 0) return null
  const totalWeight = pool.reduce((sum, item) => sum + Math.max(1, item.stationCount), 0)
  let threshold = Math.random() * totalWeight
  for (const item of pool) {
    threshold -= Math.max(1, item.stationCount)
    if (threshold <= 0) return item
  }
  return pool[pool.length - 1]
}

export function RadioGlobeView({
  countries,
  initialCountryParam,
  initialRegionParam,
}: RadioGlobeViewProps) {
  const navigate = useNavigate({ from: '/globe' })
  const yourCountryName = useUserCountry()
  const {
    currentStation,
    readAudioEnergy,
    isPlaying,
    isBuffering,
    playOrPause,
    playRandom,
    randomLoading,
    setQueue,
  } = usePlayer()

  const catalog = useMemo(() => buildGlobeCatalog(countries), [countries])

  const activeRegion: GlobeRegionId = initialRegionParam ?? 'all'

  const selectedCountry = useMemo<GlobeCountry | null>(() => {
    if (!initialCountryParam) return null
    const trimmed = initialCountryParam.trim()
    if (!trimmed) return null
    return (
      catalog.byCode.get(trimmed.toUpperCase()) ??
      catalog.byNameLower.get(trimmed.toLowerCase()) ??
      null
    )
  }, [catalog, initialCountryParam])

  const regionCountries = useMemo(
    () => filterGlobeCountriesByRegion(catalog.countries, activeRegion),
    [catalog.countries, activeRegion],
  )

  const userCountry = useMemo<GlobeCountry | null>(() => {
    if (!yourCountryName) return null
    return catalog.byNameLower.get(yourCountryName.toLowerCase()) ?? null
  }, [catalog, yourCountryName])

  const playingCountry = useMemo<GlobeCountry | null>(() => {
    if (!currentStation) return null
    if (currentStation.countryCode) {
      const byCode = catalog.byCode.get(currentStation.countryCode.toUpperCase())
      if (byCode) return byCode
    }
    if (currentStation.country) {
      return catalog.byNameLower.get(currentStation.country.toLowerCase()) ?? null
    }
    return null
  }, [catalog, currentStation])

  // Camera fly-to target state
  const cameraNonceRef = useRef(0)
  const [cameraTarget, setCameraTarget] = useState<GlobeCameraTarget | null>(() => {
    if (selectedCountry) {
      return {
        lon: selectedCountry.lon,
        lat: selectedCountry.lat,
        zoom: selectedCountry.numericId ? 1.85 : 2.35,
        nonce: 0,
      }
    }
    if (initialRegionParam) {
      const def = getGlobeRegion(initialRegionParam)
      return {
        lon: def.center[0],
        lat: def.center[1],
        zoom: def.zoom,
        nonce: 0,
      }
    }
    return null
  })

  const flyTo = useCallback((lon: number, lat: number, zoom?: number) => {
    cameraNonceRef.current += 1
    setCameraTarget({ lon, lat, zoom, nonce: cameraNonceRef.current })
  }, [])

  // Sync camera whenever URL selection changes (including browser Back/Forward or Sidebar Globe reset)
  const lastCameraKeyRef = useRef<string>(
    selectedCountry ? `c:${selectedCountry.code}` : `r:${activeRegion}`,
  )
  useEffect(() => {
    const nextKey = selectedCountry ? `c:${selectedCountry.code}` : `r:${activeRegion}`
    if (nextKey === lastCameraKeyRef.current) return
    lastCameraKeyRef.current = nextKey
    if (selectedCountry) {
      flyTo(selectedCountry.lon, selectedCountry.lat, selectedCountry.numericId ? 1.85 : 2.35)
    } else {
      const def = getGlobeRegion(activeRegion)
      flyTo(def.center[0], def.center[1], def.zoom)
    }
  }, [selectedCountry, activeRegion, flyTo])

  // When a random station is requested from World/Region overview, fly the globe to its country once loaded
  const flyOnNextStationRef = useRef(false)
  const lastStationIdRef = useRef<string | null>(currentStation?.id ?? null)

  useEffect(() => {
    const nextId = currentStation?.id ?? null
    if (nextId && nextId !== lastStationIdRef.current && flyOnNextStationRef.current) {
      flyOnNextStationRef.current = false
      if (playingCountry) {
        flyTo(playingCountry.lon, playingCountry.lat, playingCountry.numericId ? 1.85 : 2.35)
      }
    }
    lastStationIdRef.current = nextId
  }, [currentStation?.id, playingCountry, flyTo])

  // Station listing state for the selected country (scoped by country code so country switches
  // never fire a fetch using the previous country's debounced query)
  const selectedCode = selectedCountry?.code ?? null
  const [queryState, setQueryState] = useState<{ code: string | null; value: string }>({
    code: selectedCode,
    value: '',
  })
  const [debouncedState, setDebouncedState] = useState<{ code: string | null; value: string }>({
    code: selectedCode,
    value: '',
  })
  const stationQuery = queryState.code === selectedCode ? queryState.value : ''
  const debouncedQuery = debouncedState.code === selectedCode ? debouncedState.value : ''

  const [stations, setStations] = useState<Station[]>([])
  const [hasMore, setHasMore] = useState(false)
  const [loadingStations, setLoadingStations] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [reloadToken, setReloadToken] = useState(0)
  const requestIdRef = useRef(0)

  const handleStationQueryChange = useCallback(
    (value: string) => {
      setQueryState({ code: selectedCode, value })
    },
    [selectedCode],
  )

  // Clear stored query state whenever the selected country changes
  useEffect(() => {
    setQueryState((prev) =>
      prev.code === selectedCode && prev.value === '' ? prev : { code: selectedCode, value: '' },
    )
    setDebouncedState((prev) =>
      prev.code === selectedCode && prev.value === '' ? prev : { code: selectedCode, value: '' },
    )
  }, [selectedCode])

  useEffect(() => {
    const trimmed = stationQuery.trim()
    const timer = setTimeout(() => {
      setDebouncedState({ code: selectedCode, value: trimmed })
    }, STATION_SEARCH_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [selectedCode, stationQuery])

  // Fetch stations whenever selectedCountry or debouncedQuery changes
  useEffect(() => {
    void reloadToken
    if (!selectedCountry) {
      requestIdRef.current += 1
      setStations([])
      setHasMore(false)
      setLoadingStations(false)
      setLoadingMore(false)
      setError(null)
      return
    }

    const reqId = ++requestIdRef.current
    setLoadingStations(true)
    setLoadingMore(false)
    setError(null)
    setStations([])
    setHasMore(false)

    void fetchStations({
      data: {
        ...(selectedCountry.useCountryCodeQuery
          ? { countryCode: selectedCountry.code }
          : { country: selectedCountry.primaryDbCountry }),
        ...(debouncedQuery ? { query: debouncedQuery } : {}),
        pageSize: UI_PAGE_SIZE,
      },
    })
      .then((res) => {
        if (reqId !== requestIdRef.current) return
        if (!res.ok) {
          setError(res.error)
          return
        }
        setStations(res.items)
        setHasMore(res.hasMore)
      })
      .catch(() => {
        if (reqId !== requestIdRef.current) return
        setError('Failed to load stations')
      })
      .finally(() => {
        if (reqId === requestIdRef.current) {
          setLoadingStations(false)
        }
      })
  }, [selectedCountry, debouncedQuery, reloadToken])

  // Sync loaded country stations into PlayerContext queue so Next/Prev work cleanly
  const lastCursorId = stations[stations.length - 1]?.id
  useEffect(() => {
    if (!selectedCountry || stations.length === 0) return
    setQueue(stations, {
      ...(selectedCountry.useCountryCodeQuery
        ? { countryCode: selectedCountry.code }
        : { country: selectedCountry.primaryDbCountry }),
      query: debouncedQuery || undefined,
      hasMore,
      lastCursorId,
    })
  }, [selectedCountry, stations, debouncedQuery, hasMore, lastCursorId, setQueue])

  const handleSelectCountry = useCallback(
    (country: GlobeCountry) => {
      flyTo(country.lon, country.lat, country.numericId ? 1.85 : 2.35)
      void navigate({
        to: '/globe',
        search: {
          country: country.name,
          ...(activeRegion !== 'all' ? { region: activeRegion } : {}),
        },
      })
    },
    [activeRegion, flyTo, navigate],
  )

  const handleClearCountry = useCallback(() => {
    const def = getGlobeRegion(activeRegion)
    flyTo(def.center[0], def.center[1], def.zoom)
    void navigate({
      to: '/globe',
      search: activeRegion !== 'all' ? { region: activeRegion } : {},
    })
  }, [activeRegion, flyTo, navigate])

  const handleSelectRegion = useCallback(
    (region: GlobeRegionId) => {
      const def = getGlobeRegion(region)
      flyTo(def.center[0], def.center[1], def.zoom)
      void navigate({
        to: '/globe',
        search: region === 'all' ? {} : { region },
      })
    },
    [flyTo, navigate],
  )

  const handleResetView = useCallback(() => {
    const world = getGlobeRegion('all')
    flyTo(world.center[0], world.center[1], world.zoom)
    void navigate({
      to: '/globe',
      search: {},
    })
  }, [flyTo, navigate])

  const handleLocateUserCountry = useCallback(() => {
    if (!userCountry) return
    handleSelectCountry(userCountry)
  }, [userCountry, handleSelectCountry])

  const handleTuneRandom = useCallback(() => {
    if (selectedCountry) {
      void playRandom(
        selectedCountry.useCountryCodeQuery
          ? { countryCode: selectedCountry.code }
          : { country: selectedCountry.primaryDbCountry },
      )
      return
    }

    flyOnNextStationRef.current = true
    if (activeRegion === 'all') {
      void playRandom({})
      return
    }

    const picked = pickWeightedRandomCountry(regionCountries)
    if (!picked) {
      void playRandom({})
      return
    }

    void playRandom(
      picked.useCountryCodeQuery
        ? { countryCode: picked.code }
        : { country: picked.primaryDbCountry },
    )
  }, [selectedCountry, activeRegion, regionCountries, playRandom])

  const handleLoadMore = useCallback(async () => {
    if (!selectedCountry || loadingMore || !hasMore) return
    const last = stations[stations.length - 1]
    if (!last) return

    const reqId = ++requestIdRef.current
    setLoadingMore(true)
    setError(null)
    try {
      const res = await fetchStations({
        data: {
          ...(selectedCountry.useCountryCodeQuery
            ? { countryCode: selectedCountry.code }
            : { country: selectedCountry.primaryDbCountry }),
          ...(debouncedQuery ? { query: debouncedQuery } : {}),
          cursorId: last.id,
          pageSize: UI_PAGE_SIZE,
        },
      })
      if (reqId !== requestIdRef.current) return
      if (!res.ok) {
        setError(res.error)
        return
      }
      setStations((prev) => [...prev, ...res.items])
      setHasMore(res.hasMore)
    } catch {
      if (reqId !== requestIdRef.current) return
      setError('Failed to load stations')
    } finally {
      if (reqId === requestIdRef.current) {
        setLoadingMore(false)
      }
    }
  }, [selectedCountry, loadingMore, hasMore, stations, debouncedQuery])

  const handleRetry = useCallback(() => {
    setReloadToken((prev) => prev + 1)
  }, [])

  const isAudioActive = isPlaying || isBuffering

  return (
    <main className="flex min-h-0 flex-1 flex-col lg:flex-row lg:overflow-hidden">
      {/* Left/Primary Interactive Globe Stage */}
      <section
        aria-label="Interactive globe"
        className={`relative flex w-full shrink-0 flex-col overflow-hidden bg-bg lg:h-full lg:min-h-0 lg:flex-1 lg:pb-[var(--player-height)] ${
          selectedCountry
            ? 'h-[min(34dvh,260px)]'
            : 'h-[clamp(220px,calc(100dvh-var(--header-height)-var(--player-height)-15rem),48dvh)]'
        }`}
      >
        <GlobeCanvas
          countries={catalog.countries}
          byCode={catalog.byCode}
          maxStationCount={catalog.maxStationCount}
          activeRegion={activeRegion}
          selectedCountry={selectedCountry}
          playingCountry={playingCountry}
          isAudioActive={isAudioActive}
          readAudioEnergy={readAudioEnergy}
          userCountry={userCountry}
          cameraTarget={cameraTarget}
          topOverlay={<RegionBar activeRegion={activeRegion} onSelectRegion={handleSelectRegion} />}
          onSelectCountry={handleSelectCountry}
          onResetView={handleResetView}
          onLocateUserCountry={handleLocateUserCountry}
        />
      </section>

      {/* Right/Bottom Station & Country Inspector */}
      <GlobeInspector
        activeRegion={activeRegion}
        regionCountries={regionCountries}
        selectedCountry={selectedCountry}
        stations={stations}
        stationQuery={stationQuery}
        loadingStations={loadingStations}
        loadingMore={loadingMore}
        hasMore={hasMore}
        error={error}
        randomLoading={randomLoading}
        onStationQueryChange={handleStationQueryChange}
        onSelectCountry={handleSelectCountry}
        onClearCountry={handleClearCountry}
        onResetRegion={() => handleSelectRegion('all')}
        onSelectStation={playOrPause}
        onTuneRandom={handleTuneRandom}
        onLoadMore={() => {
          void handleLoadMore()
        }}
        onRetry={handleRetry}
      />
    </main>
  )
}
