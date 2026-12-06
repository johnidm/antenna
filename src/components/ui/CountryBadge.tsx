import { Globe } from 'lucide-react'

type CountryBadgeProps = {
  code: string | null
  active?: boolean
  size?: 'sm' | 'md'
}

export function CountryBadge({ code, active = false, size = 'sm' }: CountryBadgeProps) {
  const dimensions = size === 'md' ? 'h-8 w-8 text-[10px]' : 'h-6 w-6 text-[9px]'
  const iconSize = size === 'md' ? 'h-3.5 w-3.5' : 'h-3 w-3'
  const palette = active
    ? 'border-fg bg-fg text-bg'
    : 'border-border bg-surface-2 text-fg-muted group-hover:border-fg/30 group-hover:text-fg'

  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-full border font-mono font-semibold uppercase tracking-tight transition-colors ${dimensions} ${palette}`}
    >
      {code ? code.slice(0, 2) : <Globe className={iconSize} />}
    </span>
  )
}
