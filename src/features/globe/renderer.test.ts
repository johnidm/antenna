import { describe, expect, it } from 'vitest'
import { buildGlobeCatalog } from '@/domain/geo'
import {
  computeGlobeLayout,
  type GlobeRenderState,
  pickCountryAtPoint,
} from '@/features/globe/renderer'

const SAMPLE_CATALOG = buildGlobeCatalog([
  { name: 'Brazil', code: 'BR', stationCount: 780 },
  { name: 'Japan', code: 'JP', stationCount: 410 },
  { name: 'Germany', code: 'DE', stationCount: 3308 },
])

describe('computeGlobeLayout', () => {
  it('centers horizontally and vertically inside safe-area insets without overflowing', () => {
    const width = 797
    const height = 538
    const insets = { top: 50, right: 16, bottom: 58, left: 16 }

    const layout = computeGlobeLayout(width, height, insets)

    expect(layout.safeWidth).toBe(765)
    expect(layout.safeHeight).toBe(430)
    expect(layout.cx).toBeCloseTo(width / 2, 5)
    expect(layout.cy).toBeCloseTo(insets.top + layout.safeHeight / 2, 5)

    // Full sphere plus outer major azimuth ticks (+10px) must stay strictly within safe bounds
    const outerRadius = layout.baseRadius + 10
    expect(layout.cx - outerRadius).toBeGreaterThanOrEqual(insets.left)
    expect(layout.cx + outerRadius).toBeLessThanOrEqual(width - insets.right)
    expect(layout.cy - outerRadius).toBeGreaterThanOrEqual(insets.top)
    expect(layout.cy + outerRadius).toBeLessThanOrEqual(height - insets.bottom)
  })

  it('scales dynamically across desktop, tablet, and compact viewports without hardcoded overflow', () => {
    const viewports = [
      { width: 1270, height: 918, insets: { top: 50, right: 16, bottom: 58, left: 16 } },
      { width: 484, height: 606, insets: { top: 50, right: 16, bottom: 58, left: 16 } },
      { width: 790, height: 537, insets: { top: 50, right: 16, bottom: 58, left: 16 } },
      { width: 390, height: 380, insets: { top: 44, right: 12, bottom: 52, left: 12 } },
      // Very short landscape viewport where an old 80px min radius would overflow
      { width: 640, height: 210, insets: { top: 44, right: 12, bottom: 52, left: 12 } },
      { width: 320, height: 150, insets: { top: 40, right: 12, bottom: 48, left: 12 } },
    ]

    let prevRadius = Number.POSITIVE_INFINITY
    for (const vp of viewports) {
      const layout = computeGlobeLayout(vp.width, vp.height, vp.insets)
      expect(layout.baseRadius).toBeGreaterThan(0)
      expect(layout.baseRadius * 2).toBeLessThan(Math.min(layout.safeWidth, layout.safeHeight))
      expect(layout.cy - layout.baseRadius).toBeGreaterThanOrEqual(vp.insets.top)
      expect(layout.cy + layout.baseRadius).toBeLessThanOrEqual(vp.height - vp.insets.bottom)
      expect(layout.cx - layout.baseRadius).toBeGreaterThanOrEqual(vp.insets.left)
      expect(layout.cx + layout.baseRadius).toBeLessThanOrEqual(vp.width - vp.insets.right)
      expect(layout.baseRadius).toBeLessThanOrEqual(prevRadius)
      prevRadius = layout.baseRadius
    }
  })

  it('handles zero or collapsed dimensions gracefully', () => {
    expect(computeGlobeLayout(0, 500)).toEqual({
      cx: 0,
      cy: 0,
      baseRadius: 0,
      safeWidth: 0,
      safeHeight: 0,
    })

    const collapsed = computeGlobeLayout(400, 100, { top: 60, bottom: 60, left: 16, right: 16 })
    expect(collapsed.safeHeight).toBe(0)
    expect(collapsed.baseRadius).toBe(0)
  })
})

describe('pickCountryAtPoint with viewport insets', () => {
  it('picks beacons relative to the inset-centered projection center', () => {
    const brazil = SAMPLE_CATALOG.byCode.get('BR')
    expect(brazil).toBeDefined()
    if (!brazil) return

    const insets = { top: 40, right: 16, bottom: 160, left: 16 }
    const layout = computeGlobeLayout(800, 600, insets)

    const state: GlobeRenderState = {
      width: 800,
      height: 600,
      insets,
      rotation: [-brazil.lon, -brazil.lat],
      zoom: 1,
      topology: null,
      countries: SAMPLE_CATALOG.countries,
      byCode: SAMPLE_CATALOG.byCode,
      maxStationCount: SAMPLE_CATALOG.maxStationCount,
      activeRegion: 'all',
      hoveredCode: null,
      selectedCode: null,
      playingCode: null,
      isAudioActive: false,
      audioEnergy: 0,
      arcOriginCode: null,
      pulsePhase: 0,
      reducedMotion: true,
    }

    // Centering the camera on Brazil places its beacon at (layout.cx, layout.cy)
    expect(pickCountryAtPoint(layout.cx, layout.cy, state)?.code).toBe('BR')

    // Raw canvas center (400, 300) is far below the inset-shifted sphere center (400, 240)
    expect(pickCountryAtPoint(400, 300, state)).toBeNull()
  })
})
