import { useCallback, useEffect, useRef, useState } from 'react'

type UseAudioOptions = {
  src: string | null
}

type UseAudioReturn = {
  audioRef: React.RefObject<HTMLAudioElement | null>
  isPlaying: boolean
  isBuffering: boolean
  error: string | null
  play: () => void
  pause: () => void
  togglePlay: () => void
  audioProps: {
    onPlaying: () => void
    onPause: () => void
    onWaiting: () => void
    onCanPlay: () => void
    onError: () => void
  }
}

export function useAudio({ src }: UseAudioOptions): UseAudioReturn {
  const audioRef = useRef<HTMLAudioElement>(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const [isBuffering, setIsBuffering] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const play = useCallback(() => {
    const el = audioRef.current
    if (!el) return
    setIsBuffering(true)
    setError(null)
    el.play().catch((e) => {
      setError(e instanceof Error ? e.message : 'Playback failed')
      setIsBuffering(false)
    })
  }, [])

  const pause = useCallback(() => {
    const el = audioRef.current
    if (!el) return
    el.pause()
    setIsPlaying(false)
    setIsBuffering(false)
  }, [])

  const togglePlay = useCallback(() => {
    const el = audioRef.current
    if (!el) return
    if (el.paused) {
      play()
    } else {
      pause()
    }
  }, [play, pause])

  useEffect(() => {
    setIsPlaying(false)
    setIsBuffering(false)
    setError(null)
    if (!src) {
      audioRef.current?.pause()
    }
  }, [src])

  const audioProps = {
    onPlaying() {
      setIsPlaying(true)
      setIsBuffering(false)
      setError(null)
    },
    onPause() {
      setIsPlaying(false)
    },
    onWaiting() {
      setIsBuffering(true)
    },
    onCanPlay() {
      setIsBuffering(false)
    },
    onError() {
      setError('Stream unavailable')
      setIsBuffering(false)
      setIsPlaying(false)
    },
  }

  return { audioRef, isPlaying, isBuffering, error, play, pause, togglePlay, audioProps }
}
