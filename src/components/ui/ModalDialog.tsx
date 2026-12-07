import { X } from 'lucide-react'
import { type ReactNode, useEffect, useId, useRef } from 'react'
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock'
import { useFocusTrap } from '@/hooks/useFocusTrap'
import { useOnEscape } from '@/hooks/useOnEscape'

type ModalDialogProps = {
  eyebrow: ReactNode
  title: string
  subtitle?: string
  closeAriaLabel?: string
  onClose: () => void
  children: ReactNode
}

export function ModalDialog({
  eyebrow,
  title,
  subtitle,
  closeAriaLabel = 'Close dialog',
  onClose,
  children,
}: ModalDialogProps) {
  const titleId = useId()
  const panelRef = useRef<HTMLDivElement | null>(null)
  const closeButtonRef = useRef<HTMLButtonElement | null>(null)

  useBodyScrollLock(true)
  useOnEscape(onClose)
  // Registered before the close-button focus effect so it captures the element
  // focused before the dialog opened (the trigger), not the close button.
  useFocusTrap(panelRef)

  useEffect(() => {
    closeButtonRef.current?.focus()
  }, [])

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <button
        type="button"
        aria-label={closeAriaLabel}
        onClick={onClose}
        className="sidebar-backdrop fixed inset-0 cursor-default bg-black/55"
      />

      <div
        ref={panelRef}
        className="relative z-10 flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-lg border border-border bg-surface shadow-2xl"
      >
        <header className="flex items-start justify-between gap-3 border-b border-border px-4 py-3.5 sm:px-5 sm:py-4">
          <div className="min-w-0 flex-1">
            <p className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.22em] text-fg-muted">
              {eyebrow}
            </p>
            <h2
              id={titleId}
              className="mt-1 truncate font-mono text-base font-semibold tracking-tight text-fg"
              title={title}
            >
              {title}
            </h2>
            {subtitle && (
              <p className="mt-0.5 font-mono text-xs leading-relaxed text-fg-muted">{subtitle}</p>
            )}
          </div>

          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-border bg-surface text-fg-muted transition-colors hover:border-fg hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>

        <div className="overflow-y-auto px-4 py-4 sm:px-5 sm:py-5">{children}</div>
      </div>
    </div>
  )
}
