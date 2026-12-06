import { GLOBE_REGIONS, type GlobeRegionId } from '@/domain/geo'

type RegionBarProps = {
  activeRegion: GlobeRegionId
  onSelectRegion: (region: GlobeRegionId) => void
}

export function RegionBar({ activeRegion, onSelectRegion }: RegionBarProps) {
  return (
    <fieldset
      aria-label="Filter globe by region"
      className="no-scrollbar flex w-full min-w-0 max-w-full items-center gap-1.5 overflow-x-auto pb-1"
    >
      {GLOBE_REGIONS.map((region) => {
        const isActive = activeRegion === region.id
        return (
          <button
            key={region.id}
            type="button"
            onClick={() => onSelectRegion(region.id)}
            aria-pressed={isActive}
            className={`shrink-0 cursor-pointer rounded-full border px-3 py-1 font-mono text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg/40 ${
              isActive
                ? 'border-fg bg-fg text-bg'
                : 'globe-hud border-border text-fg hover:border-fg/40'
            }`}
          >
            {region.label}
          </button>
        )
      })}
    </fieldset>
  )
}
