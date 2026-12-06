import type { GeoPermissibleObjects } from 'd3-geo'
import {
  type GeoProjection,
  geoContains,
  geoDistance,
  geoGraticule10,
  geoInterpolate,
  geoOrthographic,
  geoPath,
} from 'd3-geo'
import type { GlobeCountry, GlobeRegionId } from '@/domain/geo'
import type { WorldTopology } from '@/features/globe/topology'
import { isDarkMode } from '@/lib/theme'

const GRATICULE = geoGraticule10()
const SPHERE: GeoPermissibleObjects = { type: 'Sphere' }
const HALF_PI = Math.PI / 2

export type GlobePalette = {
  isDark: boolean
  oceanCenter: string
  oceanEdge: string
  atmosphereOuter: string
  rimStroke: string
  azimuthTick: string
  graticuleStroke: string
  landEmptyFill: string
  landDimFill: string
  landStroke: string
  hoverFill: string
  hoverStroke: string
  selectedFill: string
  selectedStroke: string
  beaconFill: string
  beaconRing: string
  beaconDimFill: string
  playingFill: string
  playingPulse: string
  arcStroke: string
  fgRgb: readonly [number, number, number]
  bgRgb: readonly [number, number, number]
}

export function readGlobePalette(): GlobePalette {
  if (isDarkMode()) {
    return {
      isDark: true,
      oceanCenter: '#151515',
      oceanEdge: '#080808',
      atmosphereOuter: 'rgba(250, 250, 250, 0.055)',
      rimStroke: 'rgba(250, 250, 250, 0.22)',
      azimuthTick: 'rgba(250, 250, 250, 0.16)',
      graticuleStroke: 'rgba(250, 250, 250, 0.065)',
      landEmptyFill: '#1a1a1a',
      landDimFill: '#161616',
      landStroke: '#0a0a0a',
      hoverFill: '#787878',
      hoverStroke: '#fafafa',
      selectedFill: '#fafafa',
      selectedStroke: '#0a0a0a',
      beaconFill: '#fafafa',
      beaconRing: '#0a0a0a',
      beaconDimFill: 'rgba(250, 250, 250, 0.28)',
      playingFill: '#ffffff',
      playingPulse: '250, 250, 250',
      arcStroke: 'rgba(250, 250, 250, 0.52)',
      fgRgb: [250, 250, 250],
      bgRgb: [10, 10, 10],
    }
  }

  return {
    isDark: false,
    oceanCenter: '#ffffff',
    oceanEdge: '#ededed',
    atmosphereOuter: 'rgba(10, 10, 10, 0.045)',
    rimStroke: 'rgba(10, 10, 10, 0.22)',
    azimuthTick: 'rgba(10, 10, 10, 0.16)',
    graticuleStroke: 'rgba(10, 10, 10, 0.065)',
    landEmptyFill: '#e8e8e8',
    landDimFill: '#e4e4e4',
    landStroke: '#ffffff',
    hoverFill: '#525252',
    hoverStroke: '#0a0a0a',
    selectedFill: '#0a0a0a',
    selectedStroke: '#ffffff',
    beaconFill: '#0a0a0a',
    beaconRing: '#ffffff',
    beaconDimFill: 'rgba(10, 10, 10, 0.25)',
    playingFill: '#0a0a0a',
    playingPulse: '10, 10, 10',
    arcStroke: 'rgba(10, 10, 10, 0.45)',
    fgRgb: [10, 10, 10],
    bgRgb: [255, 255, 255],
  }
}

export type GlobeViewportInsets = {
  top: number
  right: number
  bottom: number
  left: number
}

export type GlobeLayout = {
  cx: number
  cy: number
  baseRadius: number
  safeWidth: number
  safeHeight: number
}

const MAJOR_AZIMUTH_TICK_EXTENT = 10
const MIN_DIM_FOR_TICKS = 120
const MIN_RADIUS_FOR_TICKS = 36

export type GlobeRenderState = {
  width: number
  height: number
  /** Dynamic safe-area insets (e.g. top/bottom overlays) keeping the full globe unobstructed. */
  insets?: Partial<GlobeViewportInsets>
  /** Orthographic rotation [lambda, phi] in degrees. */
  rotation: readonly [number, number]
  /** Zoom multiplier (1.0 = default fit). */
  zoom: number
  topology: WorldTopology | null
  countries: readonly GlobeCountry[]
  byCode: ReadonlyMap<string, GlobeCountry>
  maxStationCount: number
  activeRegion: GlobeRegionId
  hoveredCode: string | null
  selectedCode: string | null
  playingCode: string | null
  isAudioActive: boolean
  /** Normalized 0..1 real-time audio energy driving the live broadcast pulse. */
  audioEnergy: number
  arcOriginCode: string | null
  /** Normalized 0..1 continuous radar pulse phase. */
  pulsePhase: number
  reducedMotion: boolean
}

export function computeGlobeLayout(
  width: number,
  height: number,
  insets?: Partial<GlobeViewportInsets>,
): GlobeLayout {
  if (width <= 0 || height <= 0) {
    return { cx: 0, cy: 0, baseRadius: 0, safeWidth: 0, safeHeight: 0 }
  }

  const top = Math.max(0, insets?.top ?? 0)
  const right = Math.max(0, insets?.right ?? 0)
  const bottom = Math.max(0, insets?.bottom ?? 0)
  const left = Math.max(0, insets?.left ?? 0)

  const safeWidth = Math.max(0, width - left - right)
  const safeHeight = Math.max(0, height - top - bottom)

  const cx = left + safeWidth / 2
  const cy = top + safeHeight / 2

  const minSafeDim = Math.min(safeWidth, safeHeight)
  const breathingGap = Math.min(20, minSafeDim * 0.04)
  const tickReserve = minSafeDim >= MIN_DIM_FOR_TICKS ? MAJOR_AZIMUTH_TICK_EXTENT : 0
  const maxFittingRadius = Math.max(0, minSafeDim / 2 - tickReserve - breathingGap)
  const baseRadius = Math.max(0, Math.min(minSafeDim * 0.45, maxFittingRadius))

  return { cx, cy, baseRadius, safeWidth, safeHeight }
}

function createGlobeProjection(
  width: number,
  height: number,
  rotation: readonly [number, number],
  zoom: number,
  insets?: Partial<GlobeViewportInsets>,
): {
  projection: GeoProjection
  radius: number
  cx: number
  cy: number
  safeWidth: number
  safeHeight: number
} {
  const { cx, cy, baseRadius, safeWidth, safeHeight } = computeGlobeLayout(width, height, insets)
  const radius = baseRadius * zoom

  const projection = geoOrthographic()
    .translate([cx, cy])
    .scale(radius)
    .clipAngle(90)
    .rotate([rotation[0], rotation[1], 0])

  return { projection, radius, cx, cy, safeWidth, safeHeight }
}

function getDensityLandFill(
  stationCount: number,
  maxStationCount: number,
  isDark: boolean,
): string {
  const denom = Math.log10(Math.max(maxStationCount, 10) + 1)
  const norm = Math.min(1, Math.log10(stationCount + 1) / denom)
  if (isDark) {
    // Dark mode: richer radio density glows brighter (#242424 -> #474747)
    const v = Math.round(36 + norm * 38)
    return `rgb(${v}, ${v}, ${v})`
  }
  // Light mode: richer radio density deepens cleanly (#dadada -> #a6a6a6)
  const v = Math.round(218 - norm * 52)
  return `rgb(${v}, ${v}, ${v})`
}

function getBeaconRadius(stationCount: number, maxStationCount: number, zoom: number): number {
  const denom = Math.log10(Math.max(maxStationCount, 10) + 1)
  const norm = Math.min(1, Math.log10(stationCount + 1) / denom)
  const zoomBoost = Math.min(1.45, 0.88 + zoom * 0.14)
  return (1.8 + norm * 2.8) * zoomBoost
}

function buildGreatCircleFeature(
  from: readonly [number, number],
  to: readonly [number, number],
): GeoPermissibleObjects {
  const interpolator = geoInterpolate([from[0], from[1]], [to[0], to[1]])
  const steps = 40
  const coordinates: [number, number][] = []
  for (let i = 0; i <= steps; i++) {
    coordinates.push(interpolator(i / steps))
  }
  return {
    type: 'LineString',
    coordinates,
  }
}

export function renderGlobeFrame(
  ctx: CanvasRenderingContext2D,
  state: GlobeRenderState,
  palette: GlobePalette,
): void {
  const { width, height, rotation, zoom, topology, countries, byCode, maxStationCount } = state
  if (width <= 0 || height <= 0) return

  ctx.clearRect(0, 0, width, height)

  const { projection, radius, cx, cy, safeWidth, safeHeight } = createGlobeProjection(
    width,
    height,
    rotation,
    zoom,
    state.insets,
  )
  if (radius <= 0) return

  const path = geoPath(projection, ctx)

  // 1. Subtle outer atmosphere halo
  const haloGrad = ctx.createRadialGradient(cx, cy, radius * 0.94, cx, cy, radius * 1.18)
  haloGrad.addColorStop(0, palette.atmosphereOuter)
  haloGrad.addColorStop(1, 'rgba(0, 0, 0, 0)')
  ctx.fillStyle = haloGrad
  ctx.beginPath()
  ctx.arc(cx, cy, radius * 1.18, 0, Math.PI * 2)
  ctx.fill()

  // 2. Subtle shortwave azimuth dial ticks around outer rim (visible when globe fits inside safe viewport)
  const tickOuterRadius = radius + MAJOR_AZIMUTH_TICK_EXTENT
  if (radius >= MIN_RADIUS_FOR_TICKS && tickOuterRadius <= Math.min(safeWidth, safeHeight) / 2) {
    ctx.save()
    ctx.strokeStyle = palette.azimuthTick
    for (let deg = 0; deg < 360; deg += 15) {
      const rad = (deg * Math.PI) / 180
      const isMajor = deg % 45 === 0
      const r0 = radius + 4
      const r1 = radius + (isMajor ? 10 : 6.5)
      ctx.lineWidth = isMajor ? 1.1 : 0.75
      ctx.beginPath()
      ctx.moveTo(cx + Math.cos(rad) * r0, cy + Math.sin(rad) * r0)
      ctx.lineTo(cx + Math.cos(rad) * r1, cy + Math.sin(rad) * r1)
      ctx.stroke()
    }
    ctx.restore()
  }

  // 3. Spherical ocean base with subtle 3D radial shading
  const oceanGrad = ctx.createRadialGradient(
    cx - radius * 0.28,
    cy - radius * 0.28,
    radius * 0.08,
    cx,
    cy,
    radius,
  )
  oceanGrad.addColorStop(0, palette.oceanCenter)
  oceanGrad.addColorStop(1, palette.oceanEdge)
  ctx.beginPath()
  path(SPHERE)
  ctx.fillStyle = oceanGrad
  ctx.fill()

  // Clip interior details strictly inside the sphere
  ctx.save()
  ctx.beginPath()
  path(SPHERE)
  ctx.clip()

  // 4. Fine spherical latitude/longitude graticule
  ctx.beginPath()
  path(GRATICULE)
  ctx.strokeStyle = palette.graticuleStroke
  ctx.lineWidth = 0.7
  ctx.stroke()

  // 5. Country landmasses
  if (topology) {
    for (const item of topology.countries) {
      const code = item.alpha2
      const country = code ? byCode.get(code) : undefined
      const isSelected = Boolean(code && code === state.selectedCode)
      const isHovered = Boolean(code && code === state.hoveredCode)
      const inRegion =
        state.activeRegion === 'all' ||
        (country !== undefined && country.region === state.activeRegion)

      let fill = palette.landEmptyFill
      if (isSelected) {
        fill = palette.selectedFill
      } else if (isHovered && country) {
        fill = palette.hoverFill
      } else if (country) {
        fill = inRegion
          ? getDensityLandFill(country.stationCount, maxStationCount, palette.isDark)
          : palette.landDimFill
      } else if (state.activeRegion !== 'all') {
        fill = palette.landDimFill
      }

      ctx.beginPath()
      path(item.feature)
      ctx.fillStyle = fill
      ctx.fill()
    }

    // Shared interior borders (crisp hairlines)
    ctx.beginPath()
    path(topology.borders)
    ctx.strokeStyle = palette.landStroke
    ctx.lineWidth = Math.max(0.45, Math.min(1, 0.7 / Math.sqrt(zoom)))
    ctx.lineJoin = 'round'
    ctx.stroke()

    // Emphasized border outline on hovered or selected polygon
    for (const targetCode of [state.hoveredCode, state.selectedCode]) {
      if (!targetCode) continue
      const match = topology.countries.find((item) => item.alpha2 === targetCode)
      if (!match) continue
      ctx.beginPath()
      path(match.feature)
      ctx.strokeStyle =
        targetCode === state.selectedCode ? palette.selectedStroke : palette.hoverStroke
      ctx.lineWidth = targetCode === state.selectedCode ? 1.4 : 1.15
      ctx.stroke()
    }
  }

  // 6. Great-circle signal arc from origin country to currently playing country
  if (state.playingCode && state.arcOriginCode && state.arcOriginCode !== state.playingCode) {
    const origin = byCode.get(state.arcOriginCode)
    const target = byCode.get(state.playingCode)
    if (origin && target) {
      ctx.save()
      ctx.beginPath()
      path(buildGreatCircleFeature([origin.lon, origin.lat], [target.lon, target.lat]))
      ctx.setLineDash([4, 4])
      ctx.lineDashOffset = state.reducedMotion ? 0 : -state.pulsePhase * 24
      ctx.strokeStyle = palette.arcStroke
      ctx.lineWidth = 1.25
      ctx.stroke()
      ctx.restore()
    }
  }

  // 7. Radio beacon nodes for all catalog countries on the visible hemisphere
  const viewCenter: [number, number] = [-rotation[0], -rotation[1]]
  for (const country of countries) {
    const angularDist = geoDistance([country.lon, country.lat], viewCenter)
    if (angularDist >= HALF_PI - 0.03) continue

    const projected = projection([country.lon, country.lat])
    if (!projected) continue

    const [px, py] = projected
    const isSelected = country.code === state.selectedCode
    const isHovered = country.code === state.hoveredCode
    const isPlayingCountry = country.code === state.playingCode
    const inRegion = state.activeRegion === 'all' || country.region === state.activeRegion

    // Smooth limb fade near the horizon
    const horizonFade = Math.min(1, Math.max(0.18, Math.cos(angularDist) * 1.4))
    const dotRadius = getBeaconRadius(country.stationCount, maxStationCount, zoom)

    ctx.save()

    // Live broadcast concentric radar waves on the currently playing country
    if (isPlayingCountry) {
      const pulseRgb = isSelected
        ? palette.isDark
          ? '10, 10, 10'
          : '255, 255, 255'
        : palette.playingPulse
      const energy = Math.max(0, Math.min(1, state.audioEnergy))
      if (state.isAudioActive && !state.reducedMotion) {
        const spread = 20 + energy * 18
        for (const offset of [0, 0.5]) {
          const phase = (state.pulsePhase + offset) % 1
          const ringRadius = dotRadius + 4 + phase * spread
          const alpha = (1 - phase) * (isSelected ? 0.85 : 0.55 + energy * 0.25) * horizonFade
          ctx.beginPath()
          ctx.arc(px, py, ringRadius, 0, Math.PI * 2)
          ctx.strokeStyle = `rgba(${pulseRgb}, ${Math.min(0.95, alpha).toFixed(3)})`
          ctx.lineWidth = 1.35 + energy * 0.85
          ctx.stroke()
        }
        // Subtle inner reactive halo breathing directly with live audio amplitude
        if (energy > 0.04) {
          ctx.beginPath()
          ctx.arc(px, py, dotRadius + 2.5 + energy * 7.5, 0, Math.PI * 2)
          ctx.strokeStyle = `rgba(${pulseRgb}, ${(0.45 + energy * 0.4).toFixed(3)})`
          ctx.lineWidth = 1.1
          ctx.stroke()
        }
      } else {
        ctx.beginPath()
        ctx.arc(px, py, dotRadius + 6, 0, Math.PI * 2)
        ctx.strokeStyle = `rgba(${pulseRgb}, ${(0.55 * horizonFade).toFixed(3)})`
        ctx.lineWidth = 1.3
        ctx.stroke()
      }
    }

    // Selected or hovered reticle halo
    if (isSelected || isHovered) {
      ctx.beginPath()
      ctx.arc(px, py, dotRadius + (isSelected ? 4.5 : 3.2), 0, Math.PI * 2)
      ctx.strokeStyle = isSelected ? palette.selectedStroke : palette.beaconFill
      ctx.globalAlpha = isSelected ? 0.9 : 0.7
      ctx.lineWidth = isSelected ? 1.5 : 1.15
      ctx.stroke()
    }

    // Beacon core dot
    ctx.beginPath()
    ctx.arc(
      px,
      py,
      isSelected || isPlayingCountry ? Math.max(dotRadius, 3.6) : dotRadius,
      0,
      Math.PI * 2,
    )
    if (isSelected) {
      // Invert dot on selected solid landmass so the beacon reads crisply
      ctx.globalAlpha = 1
      ctx.fillStyle = palette.selectedStroke
      ctx.fill()
      ctx.strokeStyle = palette.selectedFill
      ctx.lineWidth = 1.5
      ctx.stroke()
    } else {
      ctx.globalAlpha = inRegion ? 0.88 * horizonFade : 0.26 * horizonFade
      ctx.fillStyle = isPlayingCountry ? palette.playingFill : palette.beaconFill
      ctx.fill()
      if (inRegion && dotRadius >= 2.6) {
        ctx.strokeStyle = palette.beaconRing
        ctx.globalAlpha = 0.65 * horizonFade
        ctx.lineWidth = 0.85
        ctx.stroke()
      }
    }

    ctx.restore()
  }

  ctx.restore()

  // 8. Crisp sphere horizon rim
  ctx.beginPath()
  path(SPHERE)
  ctx.strokeStyle = palette.rimStroke
  ctx.lineWidth = 1.15
  ctx.stroke()
}

/**
 * Resolves the country at canvas coordinates `(x, y)`:
 * 1. Checks proximity to visible hemisphere radio beacon nodes first (making
 *    islands and city-states like Singapore, Malta, and Hong Kong easy to pick).
 * 2. Falls back to spherical `projection.invert` + `geoContains` across polygons.
 */
export function pickCountryAtPoint(
  x: number,
  y: number,
  state: GlobeRenderState,
  hitRadiusPx = 14,
): GlobeCountry | null {
  const { width, height, rotation, zoom, topology, countries, byCode } = state
  if (width <= 0 || height <= 0) return null

  const { projection, radius, cx, cy } = createGlobeProjection(
    width,
    height,
    rotation,
    zoom,
    state.insets,
  )
  if (radius <= 0) return null

  // Ignore clicks outside the globe disc
  const dxCenter = x - cx
  const dyCenter = y - cy
  if (dxCenter * dxCenter + dyCenter * dyCenter > radius * radius) {
    return null
  }

  const viewCenter: [number, number] = [-rotation[0], -rotation[1]]

  // Pass 1: Nearest visible beacon within hitRadiusPx (favors in-region & microstates)
  let nearestBeacon: GlobeCountry | null = null
  let nearestDistSq = hitRadiusPx * hitRadiusPx

  for (const country of countries) {
    if (geoDistance([country.lon, country.lat], viewCenter) >= HALF_PI - 0.03) continue
    const projected = projection([country.lon, country.lat])
    if (!projected) continue
    const dx = x - projected[0]
    const dy = y - projected[1]
    const distSq = dx * dx + dy * dy
    if (distSq <= nearestDistSq) {
      // Slightly prefer countries without large polygons (islands/microstates) when dots overlap
      const isMicrostate = country.numericId === null
      if (!nearestBeacon || distSq < nearestDistSq * 0.85 || isMicrostate) {
        nearestDistSq = distSq
        nearestBeacon = country
      }
    }
  }

  if (nearestBeacon) {
    return nearestBeacon
  }

  // Pass 2: Exact polygon containment via inverse orthographic projection
  if (!topology || !projection.invert) return null
  const inverted = projection.invert([x, y])
  if (!inverted || Number.isNaN(inverted[0]) || Number.isNaN(inverted[1])) return null

  for (const item of topology.countries) {
    if (!item.alpha2) continue
    const country = byCode.get(item.alpha2)
    if (!country) continue
    if (geoContains(item.feature, inverted)) {
      return country
    }
  }

  return null
}
