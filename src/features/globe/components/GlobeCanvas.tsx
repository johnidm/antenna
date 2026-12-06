import { Crosshair, Loader2, Minus, Pause, Play, Plus, RotateCcw } from 'lucide-react'
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import type { GlobeCountry, GlobeRegionId } from '@/domain/geo'
import {
  computeGlobeLayout,
  type GlobePalette,
  type GlobeRenderState,
  type GlobeViewportInsets,
  pickCountryAtPoint,
  readGlobePalette,
  renderGlobeFrame,
} from '@/features/globe/renderer'
import { loadWorldTopology, type WorldTopology } from '@/features/globe/topology'

const MIN_ZOOM = 0.85
const MAX_ZOOM = 4.5
const DRAG_THRESHOLD_PX = 6
const IDLE_SPIN_DEG_PER_SEC = 5.5
const FLY_DURATION_MS = 650

export type GlobeCameraTarget = {
  lon: number
  lat: number
  zoom?: number
  /** Monotonic nonce so repeated fly-to requests to the same country still re-center. */
  nonce: number
}

type GlobeCanvasProps = {
  countries: readonly GlobeCountry[]
  byCode: ReadonlyMap<string, GlobeCountry>
  maxStationCount: number
  activeRegion: GlobeRegionId
  selectedCountry: GlobeCountry | null
  playingCountry: GlobeCountry | null
  isAudioActive: boolean
  readAudioEnergy: () => number
  userCountry: GlobeCountry | null
  cameraTarget: GlobeCameraTarget | null
  topOverlay?: ReactNode
  onSelectCountry: (country: GlobeCountry) => void
  onResetView: () => void
  onLocateUserCountry: () => void
}

type HoverTooltip = {
  country: GlobeCountry
  x: number
  y: number
}

type FlyAnimation = {
  startTime: number
  duration: number
  startRot: [number, number]
  targetRot: [number, number]
  startZoom: number
  targetZoom: number
}

function clampLat(lat: number): number {
  return Math.max(-82, Math.min(82, lat))
}

function wrapLon(lon: number): number {
  return ((((lon + 180) % 360) + 360) % 360) - 180
}

function shortestAngleDelta(from: number, to: number): number {
  return ((((to - from) % 360) + 540) % 360) - 180
}

function easeOutCubic(t: number): number {
  return 1 - (1 - t) ** 3
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function GlobeCanvas({
  countries,
  byCode,
  maxStationCount,
  activeRegion,
  selectedCountry,
  playingCountry,
  isAudioActive,
  readAudioEnergy,
  userCountry,
  cameraTarget,
  topOverlay,
  onSelectCountry,
  onResetView,
  onLocateUserCountry,
}: GlobeCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const topHudRef = useRef<HTMLDivElement | null>(null)
  const bottomHudRef = useRef<HTMLDivElement | null>(null)

  const [topology, setTopology] = useState<WorldTopology | null>(null)
  const [topologyError, setTopologyError] = useState(false)
  const [hoverTooltip, setHoverTooltip] = useState<HoverTooltip | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [autoRotate, setAutoRotate] = useState(true)
  const [safeArea, setSafeArea] = useState<{
    top: number
    right: number
    bottom: number
    left: number
    diameter: number
  }>({ top: 0, right: 0, bottom: 0, left: 0, diameter: 0 })

  // Mutable animation & interaction state kept in refs for 60fps canvas rendering
  const rotationRef = useRef<[number, number]>([15, -18])
  const zoomRef = useRef(1)
  const velocityRef = useRef<[number, number]>([0, 0])
  const flyRef = useRef<FlyAnimation | null>(null)
  const pulsePhaseRef = useRef(0)
  const audioEnergyRef = useRef(0)
  const hoveredCodeRef = useRef<string | null>(null)
  const sizeRef = useRef<{ width: number; height: number }>({ width: 0, height: 0 })
  const insetsRef = useRef<GlobeViewportInsets>({ top: 0, right: 0, bottom: 0, left: 0 })
  const paletteRef = useRef<GlobePalette | null>(null)
  const reducedMotionRef = useRef(false)
  const autoRotateRef = useRef(autoRotate)
  autoRotateRef.current = autoRotate

  const prevPlayingCodeRef = useRef<string | null>(null)
  const arcOriginCodeRef = useRef<string | null>(null)

  // Pointer & pinch tracking
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map())
  const dragPointerIdRef = useRef<number | null>(null)
  const dragLastRef = useRef<{ x: number; y: number; time: number } | null>(null)
  const dragTravelRef = useRef(0)
  const pinchStartRef = useRef<{ dist: number; zoom: number } | null>(null)
  const pointerInsideRef = useRef(false)

  // Keep latest props accessible inside rAF loop without tearing it down
  const propsRef = useRef({
    countries,
    byCode,
    maxStationCount,
    activeRegion,
    selectedCode: selectedCountry?.code ?? null,
    playingCode: playingCountry?.code ?? null,
    isAudioActive,
    readAudioEnergy,
    topology,
  })
  propsRef.current = {
    countries,
    byCode,
    maxStationCount,
    activeRegion,
    selectedCode: selectedCountry?.code ?? null,
    playingCode: playingCountry?.code ?? null,
    isAudioActive,
    readAudioEnergy,
    topology,
  }

  // Track great-circle arc origin when the playing country changes
  useEffect(() => {
    const nextCode = playingCountry?.code ?? null
    if (nextCode && prevPlayingCodeRef.current && prevPlayingCodeRef.current !== nextCode) {
      arcOriginCodeRef.current = prevPlayingCodeRef.current
    } else if (
      nextCode &&
      !arcOriginCodeRef.current &&
      userCountry &&
      userCountry.code !== nextCode
    ) {
      arcOriginCodeRef.current = userCountry.code
    }
    prevPlayingCodeRef.current = nextCode
  }, [playingCountry?.code, userCountry])

  // Lazy-load TopoJSON strictly on client
  useEffect(() => {
    let active = true
    reducedMotionRef.current = prefersReducedMotion()
    if (reducedMotionRef.current) {
      setAutoRotate(false)
    }

    loadWorldTopology()
      .then((loaded) => {
        if (active) setTopology(loaded)
      })
      .catch(() => {
        if (active) setTopologyError(true)
      })

    return () => {
      active = false
    }
  }, [])

  const buildRenderState = useCallback((): GlobeRenderState => {
    const p = propsRef.current
    return {
      width: sizeRef.current.width,
      height: sizeRef.current.height,
      insets: insetsRef.current,
      rotation: rotationRef.current,
      zoom: zoomRef.current,
      topology: p.topology,
      countries: p.countries,
      byCode: p.byCode,
      maxStationCount: p.maxStationCount,
      activeRegion: p.activeRegion,
      hoveredCode: hoveredCodeRef.current,
      selectedCode: p.selectedCode,
      playingCode: p.playingCode,
      isAudioActive: p.isAudioActive,
      audioEnergy: audioEnergyRef.current,
      arcOriginCode: arcOriginCodeRef.current,
      pulsePhase: pulsePhaseRef.current,
      reducedMotion: reducedMotionRef.current,
    }
  }, [])

  const drawNow = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const palette = paletteRef.current ?? readGlobePalette()
    paletteRef.current = palette
    renderGlobeFrame(ctx, buildRenderState(), palette)
  }, [buildRenderState])

  // Animation scheduler — only spins rAF while movement, pulse, or idle drift is active
  const rafIdRef = useRef<number | null>(null)
  const lastFrameTimeRef = useRef<number>(0)

  const scheduleLoop = useCallback(() => {
    if (rafIdRef.current !== null || typeof window === 'undefined') return

    const tick = (now: number) => {
      const dtSec = lastFrameTimeRef.current
        ? Math.min(0.05, (now - lastFrameTimeRef.current) / 1000)
        : 0.016
      lastFrameTimeRef.current = now

      let needsNextFrame = false
      const reduced = reducedMotionRef.current

      // 1. Fly-to camera transition
      const fly = flyRef.current
      if (fly) {
        const elapsed = now - fly.startTime
        const t = fly.duration <= 0 ? 1 : Math.min(1, elapsed / fly.duration)
        const eased = easeOutCubic(t)
        const dLon = shortestAngleDelta(fly.startRot[0], fly.targetRot[0])
        const dLat = fly.targetRot[1] - fly.startRot[1]

        rotationRef.current = [
          wrapLon(fly.startRot[0] + dLon * eased),
          clampLat(fly.startRot[1] + dLat * eased),
        ]
        zoomRef.current = fly.startZoom + (fly.targetZoom - fly.startZoom) * eased

        if (t >= 1) {
          flyRef.current = null
        } else {
          needsNextFrame = true
        }
      } else if (dragPointerIdRef.current === null) {
        // 2. Pointer release momentum inertia
        const [vx, vy] = velocityRef.current
        if (Math.abs(vx) > 0.005 || Math.abs(vy) > 0.005) {
          rotationRef.current = [
            wrapLon(rotationRef.current[0] + vx),
            clampLat(rotationRef.current[1] + vy),
          ]
          const damping = 0.91 ** (dtSec * 60)
          velocityRef.current = [vx * damping, vy * damping]
          needsNextFrame = true
        } else {
          velocityRef.current = [0, 0]
          // 3. Gentle ambient idle spin when nothing is selected and pointer is not hovering
          const shouldIdleSpin =
            autoRotateRef.current &&
            !reduced &&
            !pointerInsideRef.current &&
            propsRef.current.selectedCode === null &&
            propsRef.current.activeRegion === 'all'

          if (shouldIdleSpin) {
            rotationRef.current = [
              wrapLon(rotationRef.current[0] - IDLE_SPIN_DEG_PER_SEC * dtSec),
              rotationRef.current[1],
            ]
            needsNextFrame = true
          }
        }
      }

      // 4. Audio-reactive radar pulse on active broadcasting country
      if (propsRef.current.playingCode && propsRef.current.isAudioActive && !reduced) {
        const sample = propsRef.current.readAudioEnergy()
        audioEnergyRef.current += (sample - audioEnergyRef.current) * 0.28
        pulsePhaseRef.current =
          (pulsePhaseRef.current + dtSec * (0.5 + audioEnergyRef.current * 0.25)) % 1
        needsNextFrame = true
      } else {
        audioEnergyRef.current = 0
      }

      drawNow()

      if (needsNextFrame) {
        rafIdRef.current = window.requestAnimationFrame(tick)
      } else {
        rafIdRef.current = null
        lastFrameTimeRef.current = 0
      }
    }

    rafIdRef.current = window.requestAnimationFrame(tick)
  }, [drawNow])

  // Trigger camera fly-to when cameraTarget changes
  useEffect(() => {
    if (!cameraTarget) return
    velocityRef.current = [0, 0]
    const targetRot: [number, number] = [wrapLon(-cameraTarget.lon), clampLat(-cameraTarget.lat)]
    const targetZoom =
      cameraTarget.zoom !== undefined
        ? Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, cameraTarget.zoom))
        : zoomRef.current

    if (reducedMotionRef.current) {
      rotationRef.current = targetRot
      zoomRef.current = targetZoom
      flyRef.current = null
      drawNow()
      return
    }

    flyRef.current = {
      startTime: performance.now(),
      duration: FLY_DURATION_MS,
      startRot: [...rotationRef.current],
      targetRot,
      startZoom: zoomRef.current,
      targetZoom,
    }
    scheduleLoop()
  }, [cameraTarget, drawNow, scheduleLoop])

  // Redraw whenever reactive visual props change
  useEffect(() => {
    void topology
    void countries
    drawNow()
    if (
      (playingCountry && isAudioActive && !reducedMotionRef.current) ||
      (autoRotate && !selectedCountry && activeRegion === 'all' && !reducedMotionRef.current)
    ) {
      scheduleLoop()
    }
  }, [
    topology,
    countries,
    activeRegion,
    selectedCountry,
    playingCountry,
    isAudioActive,
    autoRotate,
    drawNow,
    scheduleLoop,
  ])

  // ResizeObserver for crisp HiDPI canvas sizing & dynamic HUD safe insets + MutationObserver for theme flips
  const hasTopOverlay = Boolean(topOverlay)
  useEffect(() => {
    void hasTopOverlay
    const container = containerRef.current
    const canvas = canvasRef.current
    if (!container || !canvas) return

    const readHorizontalPadding = (el: HTMLElement | null): { left: number; right: number } => {
      if (!el || typeof window === 'undefined') return { left: 0, right: 0 }
      const style = window.getComputedStyle(el)
      return {
        left: Number.parseFloat(style.paddingLeft) || 0,
        right: Number.parseFloat(style.paddingRight) || 0,
      }
    }

    const syncSize = () => {
      const rect = container.getBoundingClientRect()
      const width = Math.max(0, rect.width)
      const height = Math.max(0, rect.height)
      if (width <= 0 || height <= 0) return

      const topInset = topHudRef.current?.getBoundingClientRect().height ?? 0
      const bottomInset = bottomHudRef.current?.getBoundingClientRect().height ?? 0
      const { left: leftInset, right: rightInset } = readHorizontalPadding(
        bottomHudRef.current ?? topHudRef.current,
      )
      const nextInsets: GlobeViewportInsets = {
        top: topInset,
        right: rightInset,
        bottom: bottomInset,
        left: leftInset,
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const pixelWidth = Math.max(1, Math.round(width * dpr))
      const pixelHeight = Math.max(1, Math.round(height * dpr))

      sizeRef.current = { width, height }
      insetsRef.current = nextInsets

      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth
        canvas.height = pixelHeight
      }

      const ctx = canvas.getContext('2d')
      if (ctx) {
        // Use exact pixel-to-CSS ratios so the orthographic projection maintains
        // a strict 1:1 circular aspect ratio even at fractional browser zoom levels.
        ctx.setTransform(pixelWidth / width, 0, 0, pixelHeight / height, 0, 0)
      }

      const layout = computeGlobeLayout(width, height, nextInsets)
      const roundedTop = Math.round(nextInsets.top)
      const roundedRight = Math.round(nextInsets.right)
      const roundedBottom = Math.round(nextInsets.bottom)
      const roundedLeft = Math.round(nextInsets.left)
      const roundedDiameter = Math.round(layout.baseRadius * 2)

      setSafeArea((prev) =>
        prev.top === roundedTop &&
        prev.right === roundedRight &&
        prev.bottom === roundedBottom &&
        prev.left === roundedLeft &&
        prev.diameter === roundedDiameter
          ? prev
          : {
              top: roundedTop,
              right: roundedRight,
              bottom: roundedBottom,
              left: roundedLeft,
              diameter: roundedDiameter,
            },
      )

      drawNow()
    }

    syncSize()

    const resizeObserver = new ResizeObserver(syncSize)
    resizeObserver.observe(container)
    if (topHudRef.current) resizeObserver.observe(topHudRef.current)
    if (bottomHudRef.current) resizeObserver.observe(bottomHudRef.current)
    window.addEventListener('resize', syncSize)

    const themeObserver = new MutationObserver(() => {
      paletteRef.current = readGlobePalette()
      drawNow()
    })
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-theme'],
    })

    return () => {
      resizeObserver.disconnect()
      window.removeEventListener('resize', syncSize)
      themeObserver.disconnect()
      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current)
        rafIdRef.current = null
      }
    }
  }, [drawNow, hasTopOverlay])

  // Native non-passive wheel listener so scrolling over the globe zooms cleanly without page scroll
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const handleWheel = (event: WheelEvent) => {
      event.preventDefault()
      flyRef.current = null
      const factor = Math.exp(-event.deltaY * 0.0014)
      zoomRef.current = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoomRef.current * factor))
      drawNow()
    }

    canvas.addEventListener('wheel', handleWheel, { passive: false })
    return () => {
      canvas.removeEventListener('wheel', handleWheel)
    }
  }, [drawNow])

  const getLocalCoords = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    return { x: event.clientX - rect.left, y: event.clientY - rect.top }
  }

  const updateHover = (x: number, y: number, pointerType: string) => {
    const hitRadius = pointerType === 'touch' ? 22 : 14
    const hit = pickCountryAtPoint(x, y, buildRenderState(), hitRadius)
    const nextCode = hit?.code ?? null
    if (hoveredCodeRef.current !== nextCode) {
      hoveredCodeRef.current = nextCode
      drawNow()
    }
    setHoverTooltip(hit ? { country: hit, x, y } : null)
    return hit
  }

  const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (event.button !== 0 && event.pointerType === 'mouse') return
    event.currentTarget.setPointerCapture(event.pointerId)
    const pt = getLocalCoords(event)
    activePointersRef.current.set(event.pointerId, pt)

    flyRef.current = null
    velocityRef.current = [0, 0]

    if (activePointersRef.current.size === 2) {
      const [p1, p2] = [...activePointersRef.current.values()]
      pinchStartRef.current = {
        dist: Math.hypot(p2.x - p1.x, p2.y - p1.y),
        zoom: zoomRef.current,
      }
      dragPointerIdRef.current = null
      dragLastRef.current = null
      dragTravelRef.current = DRAG_THRESHOLD_PX + 1
      setIsDragging(false)
      return
    }

    dragPointerIdRef.current = event.pointerId
    dragLastRef.current = { x: pt.x, y: pt.y, time: performance.now() }
    dragTravelRef.current = 0
    setIsDragging(true)
  }

  const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getLocalCoords(event)
    if (activePointersRef.current.has(event.pointerId)) {
      activePointersRef.current.set(event.pointerId, pt)
    }

    // Two-finger pinch zoom
    if (activePointersRef.current.size === 2 && pinchStartRef.current) {
      const [p1, p2] = [...activePointersRef.current.values()]
      const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y)
      if (pinchStartRef.current.dist > 0) {
        const nextZoom = pinchStartRef.current.zoom * (dist / pinchStartRef.current.dist)
        zoomRef.current = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, nextZoom))
        drawNow()
      }
      return
    }

    if (dragPointerIdRef.current === event.pointerId && dragLastRef.current) {
      const dx = pt.x - dragLastRef.current.x
      const dy = pt.y - dragLastRef.current.y
      dragTravelRef.current += Math.hypot(dx, dy)

      const { width, height } = sizeRef.current
      const { baseRadius } = computeGlobeLayout(width, height, insetsRef.current)
      if (baseRadius <= 0) return
      const degPerPx = 180 / (Math.PI * baseRadius * zoomRef.current)

      const dLon = dx * degPerPx
      const dLat = -dy * degPerPx

      rotationRef.current = [
        wrapLon(rotationRef.current[0] + dLon),
        clampLat(rotationRef.current[1] + dLat),
      ]

      const now = performance.now()
      const dt = Math.max(8, now - dragLastRef.current.time)
      // Normalized per-16ms frame velocity for smooth inertia on release
      velocityRef.current = [(dLon / dt) * 16, (dLat / dt) * 16]
      dragLastRef.current = { x: pt.x, y: pt.y, time: now }

      if (dragTravelRef.current >= DRAG_THRESHOLD_PX) {
        if (hoveredCodeRef.current !== null) {
          hoveredCodeRef.current = null
        }
        setHoverTooltip(null)
      }

      drawNow()
      return
    }

    if (event.pointerType !== 'touch') {
      updateHover(pt.x, pt.y, event.pointerType)
    }
  }

  const handlePointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getLocalCoords(event)
    const wasPrimaryDrag = dragPointerIdRef.current === event.pointerId
    const wasClick = wasPrimaryDrag && dragTravelRef.current < DRAG_THRESHOLD_PX

    activePointersRef.current.delete(event.pointerId)
    if (activePointersRef.current.size < 2) {
      pinchStartRef.current = null
    }

    if (wasPrimaryDrag || activePointersRef.current.size === 0) {
      dragPointerIdRef.current = null
      dragLastRef.current = null
      setIsDragging(false)
    }

    if (wasClick) {
      velocityRef.current = [0, 0]
      const hit = updateHover(pt.x, pt.y, event.pointerType)
      if (hit) {
        onSelectCountry(hit)
      }
      return
    }

    if (wasPrimaryDrag && !reducedMotionRef.current) {
      scheduleLoop()
    }
  }

  const handlePointerCancel = (event: React.PointerEvent<HTMLCanvasElement>) => {
    activePointersRef.current.delete(event.pointerId)
    if (dragPointerIdRef.current === event.pointerId || activePointersRef.current.size === 0) {
      dragPointerIdRef.current = null
      dragLastRef.current = null
      setIsDragging(false)
    }
    pinchStartRef.current = null
  }

  const handlePointerEnter = () => {
    pointerInsideRef.current = true
  }

  const handlePointerLeave = () => {
    pointerInsideRef.current = false
    if (hoveredCodeRef.current !== null) {
      hoveredCodeRef.current = null
      drawNow()
    }
    setHoverTooltip(null)
    if (autoRotateRef.current && !reducedMotionRef.current) {
      scheduleLoop()
    }
  }

  const handleKeyDown = (event: React.KeyboardEvent<HTMLCanvasElement>) => {
    const step = 12 / Math.sqrt(zoomRef.current)
    let handled = true
    if (event.key === 'ArrowLeft') {
      flyRef.current = null
      rotationRef.current = [wrapLon(rotationRef.current[0] + step), rotationRef.current[1]]
    } else if (event.key === 'ArrowRight') {
      flyRef.current = null
      rotationRef.current = [wrapLon(rotationRef.current[0] - step), rotationRef.current[1]]
    } else if (event.key === 'ArrowUp') {
      flyRef.current = null
      rotationRef.current = [rotationRef.current[0], clampLat(rotationRef.current[1] - step)]
    } else if (event.key === 'ArrowDown') {
      flyRef.current = null
      rotationRef.current = [rotationRef.current[0], clampLat(rotationRef.current[1] + step)]
    } else if (event.key === '+' || event.key === '=') {
      zoomRef.current = Math.min(MAX_ZOOM, zoomRef.current * 1.25)
    } else if (event.key === '-' || event.key === '_') {
      zoomRef.current = Math.max(MIN_ZOOM, zoomRef.current / 1.25)
    } else if (event.key === 'r' || event.key === 'R') {
      onResetView()
    } else {
      handled = false
    }

    if (handled) {
      event.preventDefault()
      drawNow()
    }
  }

  const stepZoom = (multiplier: number) => {
    flyRef.current = null
    const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoomRef.current * multiplier))
    if (reducedMotionRef.current) {
      zoomRef.current = nextZoom
      drawNow()
      return
    }
    flyRef.current = {
      startTime: performance.now(),
      duration: 240,
      startRot: [...rotationRef.current],
      targetRot: [...rotationRef.current],
      startZoom: zoomRef.current,
      targetZoom: nextZoom,
    }
    scheduleLoop()
  }

  // Clamp tooltip position inside the unobstructed canvas area
  const tooltipMinTop = safeArea.top + 8
  const tooltipMaxTop = Math.max(tooltipMinTop, sizeRef.current.height - safeArea.bottom - 40)
  const tooltipLeft = hoverTooltip
    ? Math.min(Math.max(hoverTooltip.x + 14, 12), Math.max(12, sizeRef.current.width - 210))
    : 0
  const tooltipTop = hoverTooltip
    ? Math.min(Math.max(hoverTooltip.y - 44, tooltipMinTop), tooltipMaxTop)
    : 0

  return (
    <div
      ref={containerRef}
      className="relative min-h-0 w-full flex-1 select-none overflow-hidden bg-bg"
    >
      <canvas
        ref={canvasRef}
        tabIndex={0}
        aria-label="Interactive radio globe. Drag or use arrow keys to rotate, scroll or press plus and minus to zoom, and click a country or beacon to browse stations."
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onPointerEnter={handlePointerEnter}
        onPointerLeave={handlePointerLeave}
        onKeyDown={handleKeyDown}
        className={`block h-full w-full touch-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-fg/40 ${
          isDragging ? 'cursor-grabbing' : hoverTooltip ? 'cursor-pointer' : 'cursor-grab'
        }`}
      />

      {/* Top overlay (e.g. RegionBar) — measured dynamically to keep the globe centered and unobstructed */}
      {topOverlay && (
        <div
          ref={topHudRef}
          className="pointer-events-none absolute inset-x-0 top-0 z-20 px-3 pb-1 pt-3 sm:px-4 sm:pt-4"
        >
          <div className="pointer-events-auto w-full min-w-0">{topOverlay}</div>
        </div>
      )}

      {/* Minimalist loading wireframe before client TopoJSON hydrates */}
      {!topology && !topologyError && (
        <div
          aria-live="polite"
          style={{
            top: `${safeArea.top}px`,
            right: `${safeArea.right}px`,
            bottom: `${safeArea.bottom}px`,
            left: `${safeArea.left}px`,
          }}
          className="pointer-events-none absolute flex items-center justify-center"
        >
          <div
            style={
              safeArea.diameter > 0
                ? { width: `${safeArea.diameter}px`, height: `${safeArea.diameter}px` }
                : undefined
            }
            className={`flex flex-col items-center justify-center gap-2.5 rounded-full border border-dashed border-border bg-surface/50 px-4 text-center ${
              safeArea.diameter > 0 ? '' : 'aspect-square h-3/5 max-h-64 max-w-[60%]'
            }`}
          >
            <Loader2 className="h-5 w-5 animate-spin text-fg-muted" aria-hidden="true" />
            <span className="font-mono text-[11px] uppercase tracking-widest text-fg-muted">
              Loading world map...
            </span>
          </div>
        </div>
      )}

      {topologyError && (
        <div
          role="status"
          style={{
            top: `${safeArea.top}px`,
            right: `${safeArea.right}px`,
            bottom: `${safeArea.bottom}px`,
            left: `${safeArea.left}px`,
          }}
          className="pointer-events-none absolute flex items-center justify-center px-6 text-center"
        >
          <p className="font-mono text-xs text-fg-muted">
            Map geometry could not load. Use the country list to explore stations.
          </p>
        </div>
      )}

      {/* Floating hover tooltip */}
      {hoverTooltip && !isDragging && (
        <div
          role="tooltip"
          style={{ left: `${tooltipLeft}px`, top: `${tooltipTop}px` }}
          className="globe-hud pointer-events-none absolute z-20 flex items-center gap-2 rounded-md border border-border px-2.5 py-1.5 shadow-lg"
        >
          <span className="rounded-sm border border-border bg-surface-2 px-1 py-0.5 font-mono text-[10px] font-semibold uppercase text-fg">
            {hoverTooltip.country.code}
          </span>
          <span className="max-w-[140px] truncate text-xs font-medium text-fg">
            {hoverTooltip.country.name}
          </span>
          <span className="font-mono text-[10px] tabular-nums text-fg-muted">
            {hoverTooltip.country.stationCount.toLocaleString('en-US')}
          </span>
        </div>
      )}

      {/* Bottom-right camera controls */}
      <div
        ref={bottomHudRef}
        className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex items-center justify-end gap-1 px-3 pb-3 pt-1 sm:px-4 sm:pb-4"
      >
        <div className="globe-hud pointer-events-auto inline-flex items-center rounded-md border border-border p-0.5">
          <button
            type="button"
            onClick={() => stepZoom(1.35)}
            aria-label="Zoom in"
            title="Zoom in"
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-sm text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg/35"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => stepZoom(1 / 1.35)}
            aria-label="Zoom out"
            title="Zoom out"
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-sm text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg/35"
          >
            <Minus className="h-4 w-4" aria-hidden="true" />
          </button>
          <span aria-hidden="true" className="mx-0.5 h-4 w-px bg-border" />
          <button
            type="button"
            onClick={() => setAutoRotate((prev) => !prev)}
            aria-label={autoRotate ? 'Pause globe rotation' : 'Resume globe rotation'}
            aria-pressed={autoRotate}
            title={autoRotate ? 'Pause auto-rotate' : 'Resume auto-rotate'}
            className={`inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-sm transition-colors hover:bg-surface-2 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg/35 ${
              autoRotate ? 'text-fg' : 'text-fg-muted'
            }`}
          >
            {autoRotate ? (
              <Pause className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
          {userCountry && (
            <button
              type="button"
              onClick={onLocateUserCountry}
              aria-label={`Locate my country (${userCountry.name})`}
              title={`My Country — ${userCountry.name}`}
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-sm text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg/35"
            >
              <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={onResetView}
            aria-label="Reset globe view"
            title="Reset view"
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-sm text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg/35"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  )
}
