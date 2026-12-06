import { type RefObject, useCallback, useEffect, useRef, useState } from 'react'

export type VisualizerMode = 'fft' | 'ambient' | 'idle'

type AnalyserGraph = {
  ctx: AudioContext
  source: MediaElementAudioSourceNode
  analyser: AnalyserNode
  connected: boolean
}

// Each HTMLAudioElement can only be connected to one MediaElementAudioSourceNode in its lifetime.
const elementGraphs = new WeakMap<HTMLAudioElement, AnalyserGraph>()
let sharedAudioContext: AudioContext | null = null

function getOrCreateAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  if (sharedAudioContext && sharedAudioContext.state !== 'closed') {
    return sharedAudioContext
  }
  const win = globalThis as typeof globalThis & {
    AudioContext?: typeof AudioContext
    webkitAudioContext?: typeof AudioContext
  }
  const Ctor = win.AudioContext ?? win.webkitAudioContext
  if (typeof Ctor !== 'function') return null
  try {
    sharedAudioContext = new Ctor()
    return sharedAudioContext
  } catch {
    return null
  }
}

type UseAudioAnalyserOptions = {
  audioRef: RefObject<HTMLAudioElement | null>
  useCorsAudio: boolean
  isPlaying: boolean
  isMuted: boolean
  volume: number
}

export type AudioAnalyserApi = {
  visualizerMode: VisualizerMode
  resumeAnalyser: () => void
  readFrequencyData: (target: Uint8Array<ArrayBuffer>) => boolean
  readTimeDomainData: (target: Uint8Array<ArrayBuffer>) => boolean
  readAudioEnergy: () => number
}

export function useAudioAnalyser({
  audioRef,
  useCorsAudio,
  isPlaying,
  isMuted,
  volume,
}: UseAudioAnalyserOptions): AudioAnalyserApi {
  const analyserRef = useRef<AnalyserNode | null>(null)
  const attachedElRef = useRef<HTMLAudioElement | null>(null)
  const energyScratchRef = useRef<Uint8Array<ArrayBuffer> | null>(null)
  const [fftConnected, setFftConnected] = useState(false)

  const stateRef = useRef({ isPlaying, isMuted, volume })
  stateRef.current = { isPlaying, isMuted, volume }

  const detachCurrent = useCallback(() => {
    const prevEl = attachedElRef.current
    if (!prevEl) return
    const prevGraph = elementGraphs.get(prevEl)
    if (prevGraph?.connected) {
      try {
        prevGraph.source.disconnect()
        prevGraph.analyser.disconnect()
      } catch {
        // Ignore disconnect errors on already-closed audio contexts
      }
      prevGraph.connected = false
    }
    attachedElRef.current = null
  }, [])

  const resumeAnalyser = useCallback(() => {
    const ctx = getOrCreateAudioContext()
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().catch(() => {})
    }
  }, [])

  // Attach Web Audio graph strictly after CORS playback succeeds and AudioContext is running
  useEffect(() => {
    if (!useCorsAudio) {
      detachCurrent()
      analyserRef.current = null
      setFftConnected(false)
      return
    }

    if (!isPlaying) return

    const el = audioRef.current
    if (!el) return

    if (attachedElRef.current && attachedElRef.current !== el) {
      detachCurrent()
    }

    const existing = elementGraphs.get(el)
    if (existing && existing.ctx.state !== 'closed') {
      if (!existing.connected) {
        existing.source.connect(existing.analyser)
        existing.analyser.connect(existing.ctx.destination)
        existing.connected = true
      }
      attachedElRef.current = el
      analyserRef.current = existing.analyser
      setFftConnected(true)
      if (existing.ctx.state === 'suspended') {
        void existing.ctx.resume().catch(() => {})
      }
      return
    }

    const ctx = getOrCreateAudioContext()
    if (!ctx) {
      analyserRef.current = null
      setFftConnected(false)
      return
    }

    let cancelled = false

    const attachMediaElement = () => {
      if (cancelled || audioRef.current !== el || ctx.state !== 'running') return
      try {
        const source = ctx.createMediaElementSource(el)
        const analyser = ctx.createAnalyser()
        analyser.fftSize = 128
        analyser.smoothingTimeConstant = 0.8
        analyser.minDecibels = -85
        analyser.maxDecibels = -18

        source.connect(analyser)
        analyser.connect(ctx.destination)

        elementGraphs.set(el, { ctx, source, analyser, connected: true })
        attachedElRef.current = el
        analyserRef.current = analyser
        setFftConnected(true)
      } catch {
        analyserRef.current = null
        setFftConnected(false)
      }
    }

    if (ctx.state === 'running') {
      attachMediaElement()
    } else if (ctx.state === 'suspended') {
      // Only hijack <audio> output via createMediaElementSource after the context
      // actually enters 'running', so strict autoplay policies never mute live audio.
      void ctx
        .resume()
        .then(() => {
          attachMediaElement()
        })
        .catch(() => {
          if (!cancelled) {
            analyserRef.current = null
            setFftConnected(false)
          }
        })
    }

    return () => {
      cancelled = true
    }
  }, [audioRef, useCorsAudio, isPlaying, detachCurrent])

  useEffect(() => {
    return () => {
      detachCurrent()
    }
  }, [detachCurrent])

  const readFrequencyData = useCallback((target: Uint8Array<ArrayBuffer>): boolean => {
    const analyser = analyserRef.current
    if (!analyser || !stateRef.current.isPlaying) return false
    analyser.getByteFrequencyData(target)
    return true
  }, [])

  const readTimeDomainData = useCallback((target: Uint8Array<ArrayBuffer>): boolean => {
    const analyser = analyserRef.current
    if (!analyser || !stateRef.current.isPlaying) return false
    analyser.getByteTimeDomainData(target)
    return true
  }, [])

  const readAudioEnergy = useCallback((): number => {
    const { isPlaying: playing, isMuted: muted, volume: vol } = stateRef.current
    if (!playing || muted || vol <= 0.01) return 0

    const analyser = analyserRef.current
    if (!analyser) {
      // Gentle volume-weighted ambient pulse when running in non-CORS mode
      const t = performance.now() / 1000
      return Math.min(1, (0.28 + 0.16 * Math.sin(t * 2.4) + 0.1 * Math.sin(t * 5.1)) * vol)
    }

    const bins = analyser.frequencyBinCount
    if (!energyScratchRef.current || energyScratchRef.current.length !== bins) {
      energyScratchRef.current = new Uint8Array(new ArrayBuffer(bins))
    }
    const data = energyScratchRef.current
    analyser.getByteFrequencyData(data)

    // Weight lower/mid broadcast frequencies where voice and beat live
    const sampleCount = Math.min(bins, 36)
    let sum = 0
    for (let i = 0; i < sampleCount; i++) {
      sum += data[i]
    }
    return sampleCount > 0 ? Math.min(1, sum / (sampleCount * 210)) : 0
  }, [])

  const visualizerMode: VisualizerMode = !isPlaying ? 'idle' : fftConnected ? 'fft' : 'ambient'

  return {
    visualizerMode,
    resumeAnalyser,
    readFrequencyData,
    readTimeDomainData,
    readAudioEnergy,
  }
}
