import Avatar from 'boring-avatars'
import { useState } from 'react'

type StationAvatarProps = {
  stationId: string
  stationName: string
  logoUrl: string | null
  variant?: 'card' | 'compact' | 'profile'
}

export function StationAvatar({
  stationId,
  stationName,
  logoUrl,
  variant = 'card',
}: StationAvatarProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null)

  const initial = stationName.charAt(0).toUpperCase()
  const showLogo = Boolean(logoUrl) && failedUrl !== logoUrl

  if (variant === 'compact') {
    if (showLogo && logoUrl) {
      return (
        <img
          src={logoUrl}
          alt=""
          height={56}
          width={56}
          onError={() => setFailedUrl(logoUrl)}
          className="h-11 w-11 rounded-lg border border-border bg-surface-2 object-contain p-1 shadow-sm sm:h-14 sm:w-14"
        />
      )
    }

    return (
      <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-border bg-surface-2 font-mono text-base font-semibold text-fg-muted shadow-sm sm:h-14 sm:w-14">
        {initial}
      </div>
    )
  }

  if (variant === 'profile') {
    return (
      <div className="relative h-28 w-28 shrink-0 overflow-hidden rounded-md border border-border bg-surface-2 sm:h-36 sm:w-36">
        {showLogo && logoUrl ? (
          <img
            src={logoUrl}
            alt=""
            height={144}
            width={144}
            onError={() => setFailedUrl(logoUrl)}
            className="h-full w-full object-contain p-3"
          />
        ) : (
          <div className="relative flex h-full w-full items-center justify-center p-3">
            <div className="relative h-full w-full">
              <Avatar size="100%" name={stationId} variant="marble" square />
              <span
                aria-hidden="true"
                className="absolute inset-0 flex items-center justify-center font-mono text-4xl font-bold text-white mix-blend-overlay drop-shadow-[0_2px_6px_rgba(0,0,0,0.35)] sm:text-5xl"
              >
                {initial}
              </span>
            </div>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="relative aspect-[2/1] w-full overflow-hidden rounded-t-lg border-b border-border bg-surface-2">
      {showLogo && logoUrl ? (
        <img
          src={logoUrl}
          alt=""
          loading="lazy"
          onError={() => setFailedUrl(logoUrl)}
          className="absolute inset-0 h-full w-full object-contain p-3.5 transition-transform duration-300 group-hover:scale-[1.04] sm:p-4"
        />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center p-4 transition-transform duration-300 group-hover:scale-[1.03]">
          <div className="relative h-full w-full">
            <Avatar size="100%" name={stationId} variant="marble" square />
            <span
              aria-hidden="true"
              className="absolute inset-0 flex items-center justify-center font-mono text-4xl font-bold text-white mix-blend-overlay drop-shadow-[0_2px_6px_rgba(0,0,0,0.35)]"
            >
              {initial}
            </span>
          </div>
        </div>
      )}
    </div>
  )
}
