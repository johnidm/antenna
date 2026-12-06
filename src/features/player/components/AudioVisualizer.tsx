import { Activity, BarChart3 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { VisualizerMode } from '@/features/player/hooks/useAudioAnalyser'
import { isDarkMode } from '@/lib/theme'

export type VisualizerStyle = 'spectrum' | 'wave'

type AudioVisualizerProps = {
  variant: 'mini' | 'deck'
  isPlaying: boolean
  isBuffering: boolean
  isMuted: boolean
  volume: number
  visualizerMode: VisualizerMode
  readFrequencyData: (target: Uint8Array<ArrayBuffer>) => boolean
  readTimeDomainData: (target: Uint8Array<ArrayBuffer>) => boolean
  styleMode?: VisualizerStyle
  onStyleModeChange?: (mode: VisualizerStyle) => void
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function readPalette(): { fg: string; fgMuted: string; grid: string } {
  if (isDarkMode()) {
    return {
      fg: '#fafafa',
      fgMuted: 'rgba(250, 250, 250, 0.34)',
      grid: 'rgba(250, 250, 250, 0.08)',
    }
  }
  return {
    fg: '#0a0a0a',
    fgMuted: 'rgba(10, 10, 10, 0.3)',
    grid: 'rgba(10, 10, 10, 0.08)',
  }
}

function computeAmbientBar(index: number, count: number, timeSec: number, gain: number): number {
  const norm = count > 1 ? index / (count - 1) : 0.5
  const envelope = Math.sin(norm * Math.PI) * 0.65 + 0.35
  const wave1 = Math.sin(timeSec * 3.1 + index * 0.55) * 0.5 + 0.5
  const wave2 = Math.sin(timeSec * 5.3 - index * 0.85) * 0.5 + 0.5
  const wave3 = Math.cos(timeSec * 1.9 + index * 1.15) * 0.5 + 0.5
  const combined = wave1 * 0.45 + wave2 * 0.35 + wave3 * 0.2
  return Math.max(0.06, Math.min(0.95, combined * envelope * (0.28 + gain * 0.72)))
}

export function AudioVisualizer({
  variant,
  isPlaying,
  isBuffering,
  isMuted,
  volume,
  visualizerMode,
  readFrequencyData,
  readTimeDomainData,
  styleMode = 'spectrum',
  onStyleModeChange,
}: AudioVisualizerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const freqBufferRef = useRef<Uint8Array<ArrayBuffer> | null>(null)
  const timeBufferRef = useRef<Uint8Array<ArrayBuffer> | null>(null)
  const peaksRef = useRef<Float32Array | null>(null)
  const [reducedMotion, setReducedMotion] = useState(false)

  const propsRef = useRef({
    isPlaying,
    isBuffering,
    isMuted,
    volume,
    visualizerMode,
    readFrequencyData,
    readTimeDomainData,
    styleMode,
    variant,
  })
  propsRef.current = {
    isPlaying,
    isBuffering,
    isMuted,
    volume,
    visualizerMode,
    readFrequencyData,
    readTimeDomainData,
    styleMode,
    variant,
  }

  useEffect(() => {
    setReducedMotion(prefersReducedMotion())
  }, [])

  useEffect(() => {
    void isPlaying
    void isBuffering
    void isMuted
    void volume
    void visualizerMode
    void styleMode

    const container = containerRef.current
    const canvas = canvasRef.current
    if (!container || !canvas) return

    let width = 0
    let height = 0
    let palette = readPalette()
    let rafId: number | null = null
    let disposed = false

    const syncSize = () => {
      const rect = container.getBoundingClientRect()
      width = Math.max(0, Math.floor(rect.width))
      height = Math.max(0, Math.floor(rect.height))
      if (width <= 0 || height <= 0) return
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.floor(width * dpr)
      canvas.height = Math.floor(height * dpr)
      const ctx = canvas.getContext('2d')
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      }
    }

    const drawFrame = (nowMs: number) => {
      if (width <= 0 || height <= 0) return
      const ctx = canvas.getContext('2d')
      if (!ctx) return

      const p = propsRef.current
      const gain = p.isMuted ? 0 : p.volume
      const activeAudio = p.isPlaying && !p.isMuted && gain > 0.01
      const timeSec = nowMs / 1000

      ctx.clearRect(0, 0, width, height)

      // Subtle center reference hairline on deck variant
      if (p.variant === 'deck') {
        ctx.strokeStyle = palette.grid
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(0, height / 2)
        ctx.lineTo(width, height / 2)
        ctx.stroke()
      }

      const mode = p.variant === 'mini' ? 'spectrum' : p.styleMode

      if (mode === 'wave') {
        if (!timeBufferRef.current) {
          timeBufferRef.current = new Uint8Array(new ArrayBuffer(128))
        }
        const timeBuf = timeBufferRef.current
        const hasFftWave = activeAudio && !reducedMotion && p.readTimeDomainData(timeBuf)

        ctx.beginPath()
        ctx.strokeStyle = activeAudio ? palette.fg : palette.fgMuted
        ctx.lineWidth = 1.6
        ctx.lineJoin = 'round'

        const samples = 64
        const midY = height / 2
        const maxAmp = height * 0.4

        for (let i = 0; i < samples; i++) {
          const x = (i / (samples - 1)) * width
          let y = midY

          if (hasFftWave) {
            const sampleIndex = Math.min(
              timeBuf.length - 1,
              Math.floor((i / samples) * timeBuf.length),
            )
            const centered = (timeBuf[sampleIndex] - 128) / 128
            const clampedOffset = Math.max(-maxAmp, Math.min(maxAmp, centered * maxAmp * 2.4))
            y = midY + clampedOffset
          } else if (activeAudio && !reducedMotion) {
            const norm = i / (samples - 1)
            const windowFn = Math.sin(norm * Math.PI)
            const s1 = Math.sin(norm * Math.PI * 5 + timeSec * 4.4) * 0.55
            const s2 = Math.sin(norm * Math.PI * 11 - timeSec * 6.8) * 0.3
            const s3 = Math.sin(norm * Math.PI * 2.5 + timeSec * 2.1) * 0.15
            y = midY + (s1 + s2 + s3) * windowFn * maxAmp * (0.28 + gain * 0.65)
          } else if (p.isBuffering && !reducedMotion) {
            const norm = i / (samples - 1)
            y = midY + Math.sin(norm * Math.PI * 4 + timeSec * 3.5) * 3
          }

          if (i === 0) {
            ctx.moveTo(x, y)
          } else {
            ctx.lineTo(x, y)
          }
        }
        ctx.stroke()
        return
      }

      // Spectrum bar meter
      const barCount =
        p.variant === 'mini' ? 14 : Math.max(24, Math.min(44, Math.floor(width / 10)))
      const gap = p.variant === 'mini' ? 2 : 3
      const barWidth = Math.max(2, (width - gap * (barCount - 1)) / barCount)
      const totalWidth = barCount * barWidth + (barCount - 1) * gap
      const startX = (width - totalWidth) / 2

      if (!freqBufferRef.current) {
        freqBufferRef.current = new Uint8Array(new ArrayBuffer(64))
      }
      if (!peaksRef.current || peaksRef.current.length !== barCount) {
        peaksRef.current = new Float32Array(barCount)
      }

      const freqBuf = freqBufferRef.current
      const peaks = peaksRef.current
      const hasLiveFft = activeAudio && !reducedMotion && p.readFrequencyData(freqBuf)
      const maxBarHeight = height - (p.variant === 'deck' ? 6 : 2)

      for (let i = 0; i < barCount; i++) {
        let level = 0.08
        if (hasLiveFft) {
          // Focus on the musical core bins (0..32) where 128kbps MP3/AAC energy lives
          const binIndex = Math.min(34, Math.floor((i / barCount) * 32))
          level = Math.max(0.06, Math.min(1, (freqBuf[binIndex] / 255) * 1.12))
        } else if (activeAudio) {
          level = reducedMotion
            ? 0.25 + ((i * 7) % 5) * 0.1
            : computeAmbientBar(i, barCount, timeSec, gain)
        } else if (p.isBuffering && !reducedMotion) {
          const pulse = Math.sin(timeSec * 4.2 - i * 0.35) * 0.5 + 0.5
          level = 0.08 + pulse * 0.22
        }

        const barHeight = Math.max(2, level * maxBarHeight)
        const x = startX + i * (barWidth + gap)
        const y = p.variant === 'deck' ? height - barHeight - 2 : (height - barHeight) / 2

        ctx.fillStyle = activeAudio ? palette.fg : palette.fgMuted
        ctx.fillRect(x, y, barWidth, barHeight)

        // Studio peak-hold cap on full deck visualizer
        if (p.variant === 'deck' && activeAudio && !reducedMotion) {
          peaks[i] = Math.max(level, peaks[i] - 0.012)
          const peakY = Math.max(1, height - peaks[i] * maxBarHeight - 4)
          ctx.fillStyle = palette.fgMuted
          ctx.fillRect(x, peakY, barWidth, 1.5)
        } else {
          peaks[i] = 0
        }
      }
    }

    const shouldAnimate = () => {
      if (disposed || reducedMotion || width <= 0 || height <= 0) return false
      if (typeof document !== 'undefined' && document.hidden) return false
      const p = propsRef.current
      return (p.isPlaying && !p.isMuted && p.volume > 0.01) || p.isBuffering
    }

    const loop = (now: number) => {
      drawFrame(now)
      if (shouldAnimate()) {
        rafId = window.requestAnimationFrame(loop)
      } else {
        rafId = null
      }
    }

    const startOrDraw = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId)
        rafId = null
      }
      drawFrame(performance.now())
      if (shouldAnimate()) {
        rafId = window.requestAnimationFrame(loop)
      }
    }

    syncSize()
    startOrDraw()

    const resizeObserver = new ResizeObserver(() => {
      syncSize()
      startOrDraw()
    })
    resizeObserver.observe(container)

    const themeObserver = new MutationObserver(() => {
      palette = readPalette()
      drawFrame(performance.now())
    })
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-theme'],
    })

    const handleVisibility = () => {
      startOrDraw()
    }
    document.addEventListener('visibilitychange', handleVisibility)

    return () => {
      disposed = true
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId)
      }
      resizeObserver.disconnect()
      themeObserver.disconnect()
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [isPlaying, isBuffering, isMuted, volume, visualizerMode, styleMode, reducedMotion])

  if (variant === 'mini') {
    return (
      <div ref={containerRef} aria-hidden="true" className="h-6 w-16 shrink-0 overflow-hidden">
        <canvas ref={canvasRef} className="block h-full w-full" />
      </div>
    )
  }

  const signalBadge = !isPlaying
    ? isBuffering
      ? 'TUNING'
      : 'STANDBY'
    : isMuted
      ? 'MUTED'
      : visualizerMode === 'fft'
        ? 'LIVE FFT'
        : 'SIGNAL'

  return (
    <div className="rounded-lg border border-border bg-surface-2/70 p-2.5">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-widest text-fg-muted">
          <span
            aria-hidden="true"
            className={`h-1.5 w-1.5 rounded-full ${isPlaying && !isMuted ? 'live-dot bg-fg' : 'bg-fg-muted/50'}`}
          />
          {signalBadge}
        </span>

        {onStyleModeChange && (
          <fieldset
            aria-label="Visualizer style"
            className="inline-flex items-center rounded-sm border border-border bg-surface p-0.5"
          >
            <button
              type="button"
              onClick={() => onStyleModeChange('spectrum')}
              aria-pressed={styleMode === 'spectrum'}
              title="Spectrum bars"
              className={`inline-flex h-6 cursor-pointer items-center gap-1 rounded-xs px-2 font-mono text-[10px] uppercase tracking-wider transition-colors ${
                styleMode === 'spectrum' ? 'bg-fg text-bg' : 'text-fg-muted hover:text-fg'
              }`}
            >
              <BarChart3 className="h-3 w-3" aria-hidden="true" />
              <span>Bars</span>
            </button>
            <button
              type="button"
              onClick={() => onStyleModeChange('wave')}
              aria-pressed={styleMode === 'wave'}
              title="Oscilloscope waveform"
              className={`inline-flex h-6 cursor-pointer items-center gap-1 rounded-xs px-2 font-mono text-[10px] uppercase tracking-wider transition-colors ${
                styleMode === 'wave' ? 'bg-fg text-bg' : 'text-fg-muted hover:text-fg'
              }`}
            >
              <Activity className="h-3 w-3" aria-hidden="true" />
              <span>Wave</span>
            </button>
          </fieldset>
        )}
      </div>

      <div ref={containerRef} aria-hidden="true" className="h-14 w-full sm:h-16">
        <canvas ref={canvasRef} className="block h-full w-full" />
      </div>
    </div>
  )
}
