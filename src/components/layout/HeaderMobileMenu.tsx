import { Check, MessageSquarePlus, MoreVertical, Plus } from 'lucide-react'
import { type KeyboardEvent as ReactKeyboardEvent, useEffect, useId, useRef, useState } from 'react'
import { THEME_OPTIONS } from '@/components/layout/ThemeControl'
import { Github } from '@/components/ui/BrandIcons'
import { LINKS } from '@/config/links'
import { useOptionalCommunityDialog } from '@/features/community/CommunityDialogContext'
import { useTheme } from '@/hooks/useTheme'
import type { ThemeMode } from '@/lib/theme'

/**
 * Collapses header action buttons and theme selection into a single overflow menu on mobile viewports.
 */
export function HeaderMobileMenu() {
  const communityDialog = useOptionalCommunityDialog()
  const { mode, setMode } = useTheme()
  const [open, setOpen] = useState(false)
  const menuId = useId()
  const themeLabelId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return

    function handlePointerDown(event: PointerEvent) {
      const target = event.target
      if (!(target instanceof Node)) return
      if (!rootRef.current?.contains(target)) setOpen(false)
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false)
        buttonRef.current?.focus()
      }
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus()
  }, [open])

  // The menu is only reachable below the `sm` breakpoint; close it when the viewport grows past it.
  useEffect(() => {
    if (!open || typeof window.matchMedia !== 'function') return
    const query = window.matchMedia('(min-width: 640px)')
    function handleChange(event: MediaQueryListEvent) {
      if (event.matches) setOpen(false)
    }
    query.addEventListener('change', handleChange)
    return () => query.removeEventListener('change', handleChange)
  }, [open])

  function closeAndRun(action?: () => void) {
    setOpen(false)
    buttonRef.current?.focus()
    action?.()
  }

  function selectThemeMode(next: ThemeMode) {
    setMode(next)
    setOpen(false)
    buttonRef.current?.focus()
  }

  function onMenuKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLButtonElement>(
        '[role="menuitem"], [role="menuitemradio"]',
      ) ?? [],
    )
    const index = items.indexOf(document.activeElement as HTMLButtonElement)

    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const down = event.key === 'ArrowDown'
      const nextIndex =
        index < 0
          ? down
            ? 0
            : items.length - 1
          : (index + (down ? 1 : -1) + items.length) % items.length
      items[nextIndex]?.focus()
      return
    }

    if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault()
      items[event.key === 'Home' ? 0 : items.length - 1]?.focus()
      return
    }

    if (event.key === 'Tab') {
      // Return focus to the trigger so the browser's default Tab move continues from it.
      setOpen(false)
      buttonRef.current?.focus()
    }
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-label="More actions"
        title="More actions"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((value) => !value)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown') {
            event.preventDefault()
            setOpen(true)
          }
        }}
        className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-border bg-surface text-fg transition-colors hover:border-fg hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg/35"
      >
        <MoreVertical className="h-4 w-4" aria-hidden="true" />
      </button>

      {open && (
        <div
          id={menuId}
          ref={menuRef}
          role="menu"
          aria-label="More actions"
          onKeyDown={onMenuKeyDown}
          className="absolute right-0 top-full z-50 mt-2 w-56 rounded-lg border border-border bg-surface p-1 shadow-lg"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => closeAndRun(() => communityDialog?.openSubmitStationDialog())}
            className="flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm text-fg transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg/35"
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Submit a Station</span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => closeAndRun(() => communityDialog?.openSuggestionDialog())}
            className="flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm text-fg transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg/35"
          >
            <MessageSquarePlus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Have a suggestion?</span>
          </button>

          <a
            href={LINKS.github}
            target="_blank"
            rel="noopener noreferrer"
            role="menuitem"
            onClick={() => closeAndRun()}
            className="flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm text-fg transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg/35"
          >
            <Github className="h-4 w-4 shrink-0" />
            <span>Star on GitHub</span>
          </a>

          <hr className="my-1 border-0 border-t border-border" />

          {/* biome-ignore lint/a11y/useSemanticElements: a <fieldset> is not valid inside role="menu" */}
          <div role="group" aria-labelledby={themeLabelId}>
            <div
              id={themeLabelId}
              className="px-2.5 py-1.5 font-mono text-[11px] uppercase tracking-wider text-fg-muted"
            >
              Theme
            </div>

            {THEME_OPTIONS.map((option) => {
              const selected = option.mode === mode
              const Icon = option.Icon
              return (
                <button
                  key={option.mode}
                  type="button"
                  role="menuitemradio"
                  aria-checked={selected}
                  onClick={() => selectThemeMode(option.mode)}
                  className={`flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm text-fg transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg/35 ${
                    selected ? 'bg-surface-2' : ''
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{option.label}</span>
                  {selected && <Check className="ml-auto h-4 w-4 shrink-0" aria-hidden="true" />}
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
