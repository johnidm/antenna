import Avatar from 'boring-avatars'
import { type SyntheticEvent, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { toSafeHttpUrl } from '@/domain/station'

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect

type StationAvatarProps = {
  stationId: string
  stationName: string
  logoUrl: string | null
  variant?: 'card' | 'compact' | 'profile'
}

type LogoStatus = 'loading' | 'loaded' | 'failed'

type GeneratedAvatarProps = {
  seed: string
  initial: string
  textSizeClassName: string
}

function getStationInitial(stationName: string): string {
  return Array.from(stationName.trim())[0]?.toUpperCase() ?? '?'
}

function hasValidImageDimensions(img: HTMLImageElement): boolean {
  return img.naturalWidth > 0 && img.naturalHeight > 0
}

function GeneratedAvatar({ seed, initial, textSizeClassName }: GeneratedAvatarProps) {
  return (
    <div aria-hidden="true" className="relative h-full w-full">
      <Avatar size="100%" name={seed} variant="beam" square aria-hidden="true" />
      <span
        className={`absolute inset-0 flex items-center justify-center font-mono font-bold text-white mix-blend-overlay drop-shadow-[0_2px_6px_rgba(0,0,0,0.35)] ${textSizeClassName}`}
      >
        {initial}
      </span>
    </div>
  )
}

export function StationAvatar({
  stationId,
  stationName,
  logoUrl,
  variant = 'card',
}: StationAvatarProps) {
  const safeLogoUrl = toSafeHttpUrl(logoUrl)
  const [logoState, setLogoState] = useState<{ url: string; status: LogoStatus } | null>(null)
  const imgRef = useRef<HTMLImageElement | null>(null)

  const initial = getStationInitial(stationName)
  const status: LogoStatus = !safeLogoUrl
    ? 'failed'
    : logoState?.url === safeLogoUrl
      ? logoState.status
      : 'loading'

  const isLoaded = status === 'loaded'
  const shouldRenderImage = Boolean(safeLogoUrl) && status !== 'failed'

  useIsomorphicLayoutEffect(() => {
    if (!safeLogoUrl) return
    const img = imgRef.current
    if (!img?.complete) return

    if (hasValidImageDimensions(img)) {
      setLogoState({ url: safeLogoUrl, status: 'loaded' })
    } else if (variant !== 'card' || img.currentSrc !== '') {
      // Only mark as failed on mount when the browser actually attempted to load the image.
      // Checking `currentSrc !== ''` for `loading="lazy"` card images avoids falsely marking
      // offscreen deferred images as failed in WebKit edge cases where an unrequested lazy
      // image can transiently report `complete === true && naturalWidth === 0`.
      setLogoState({ url: safeLogoUrl, status: 'failed' })
    }
  }, [safeLogoUrl, variant])

  const handleLoad = (event: SyntheticEvent<HTMLImageElement>) => {
    if (!safeLogoUrl) return
    setLogoState({
      url: safeLogoUrl,
      status: hasValidImageDimensions(event.currentTarget) ? 'loaded' : 'failed',
    })
  }

  const handleError = () => {
    if (!safeLogoUrl) return
    setLogoState({ url: safeLogoUrl, status: 'failed' })
  }

  if (variant === 'compact') {
    return (
      <div className="relative flex h-11 w-11 items-center justify-center overflow-hidden rounded-lg border border-border bg-surface-2 shadow-sm sm:h-14 sm:w-14">
        {!isLoaded && (
          <GeneratedAvatar
            seed={stationId}
            initial={initial}
            textSizeClassName="text-lg sm:text-xl"
          />
        )}
        {shouldRenderImage && safeLogoUrl && (
          <img
            key={safeLogoUrl}
            ref={imgRef}
            src={safeLogoUrl}
            alt=""
            height={56}
            width={56}
            decoding="async"
            referrerPolicy="no-referrer"
            onLoad={handleLoad}
            onError={handleError}
            className={`absolute inset-0 h-full w-full object-contain p-1 transition-opacity duration-200 ${
              isLoaded ? 'opacity-100' : 'pointer-events-none opacity-0'
            }`}
          />
        )}
      </div>
    )
  }

  if (variant === 'profile') {
    return (
      <div className="relative h-28 w-28 shrink-0 overflow-hidden rounded-md border border-border bg-surface-2 sm:h-36 sm:w-36">
        {!isLoaded && (
          <div className="relative flex h-full w-full items-center justify-center p-3">
            <GeneratedAvatar
              seed={stationId}
              initial={initial}
              textSizeClassName="text-4xl sm:text-5xl"
            />
          </div>
        )}
        {shouldRenderImage && safeLogoUrl && (
          <img
            key={safeLogoUrl}
            ref={imgRef}
            src={safeLogoUrl}
            alt=""
            height={144}
            width={144}
            decoding="async"
            referrerPolicy="no-referrer"
            onLoad={handleLoad}
            onError={handleError}
            className={`absolute inset-0 h-full w-full object-contain p-3 transition-opacity duration-200 ${
              isLoaded ? 'opacity-100' : 'pointer-events-none opacity-0'
            }`}
          />
        )}
      </div>
    )
  }

  return (
    <div className="relative aspect-[2/1] w-full overflow-hidden rounded-t-lg border-b border-border bg-surface-2">
      {!isLoaded && (
        <div className="absolute inset-0 flex items-center justify-center p-4 transition-transform duration-300 group-hover:scale-[1.03]">
          <GeneratedAvatar seed={stationId} initial={initial} textSizeClassName="text-4xl" />
        </div>
      )}
      {shouldRenderImage && safeLogoUrl && (
        <img
          key={safeLogoUrl}
          ref={imgRef}
          src={safeLogoUrl}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={handleLoad}
          onError={handleError}
          className={`absolute inset-0 h-full w-full object-contain p-3.5 transition-[opacity,transform] duration-300 sm:p-4 ${
            isLoaded ? 'opacity-100 group-hover:scale-[1.04]' : 'pointer-events-none opacity-0'
          }`}
        />
      )}
    </div>
  )
}
