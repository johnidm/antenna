import { useEffect, useRef } from 'react'

type PlayerShortcutHandlers = {
  enabled: boolean
  isDeckExpanded: boolean
  canPrev: boolean
  canNext: boolean
  onTogglePlay: () => void
  onToggleMute: () => void
  onPlayPrev: () => void
  onPlayNext: () => void
  onPlayRandom: () => void
  onToggleFavorite: () => void
  onToggleDeck: () => void
  onCloseDeck: () => void
}

const NON_TEXT_INPUT_TYPES = new Set([
  'button',
  'checkbox',
  'color',
  'file',
  'hidden',
  'image',
  'radio',
  'range',
  'reset',
  'submit',
])

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true
  if (tag === 'INPUT') {
    const type = (target as HTMLInputElement).type.toLowerCase()
    return !NON_TEXT_INPUT_TYPES.has(type)
  }
  if (target.isContentEditable) return true
  return target.closest('[contenteditable="true"]') !== null
}

function isInteractiveElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.tagName === 'INPUT') return true
  return target.closest('button, a, [role="button"], [role="slider"], summary') !== null
}

export function usePlayerShortcuts(handlers: PlayerShortcutHandlers): void {
  const ref = useRef(handlers)
  ref.current = handlers

  useEffect(() => {
    if (!handlers.enabled || typeof window === 'undefined') return

    const handleKeyDown = (event: KeyboardEvent) => {
      const current = ref.current
      if (!current.enabled) return
      if (event.ctrlKey || event.metaKey || event.altKey) return

      if (event.key === 'Escape' && current.isDeckExpanded) {
        event.preventDefault()
        current.onCloseDeck()
        return
      }

      if (isEditableElement(event.target)) return

      const key = event.key
      if (key === ' ') {
        if (isInteractiveElement(event.target)) return
        event.preventDefault()
        current.onTogglePlay()
        return
      }

      const lower = key.toLowerCase()
      if (lower === 'k') {
        event.preventDefault()
        current.onTogglePlay()
      } else if (lower === 'm') {
        event.preventDefault()
        current.onToggleMute()
      } else if (key === '[') {
        if (!current.canPrev) return
        event.preventDefault()
        current.onPlayPrev()
      } else if (key === ']') {
        if (!current.canNext) return
        event.preventDefault()
        current.onPlayNext()
      } else if (lower === 's') {
        event.preventDefault()
        current.onPlayRandom()
      } else if (lower === 'f') {
        event.preventDefault()
        current.onToggleFavorite()
      } else if (lower === 'e') {
        event.preventDefault()
        current.onToggleDeck()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [handlers.enabled])
}
