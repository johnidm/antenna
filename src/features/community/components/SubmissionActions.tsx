import { Loader2 } from 'lucide-react'

type SubmissionActionsProps = {
  label: string
  submittingLabel: string
  submitting: boolean
  disabled: boolean
  onCancel: () => void
}

/** The Cancel and submit row at the foot of a Submission form. */
export function SubmissionActions({
  label,
  submittingLabel,
  submitting,
  disabled,
  onCancel,
}: SubmissionActionsProps) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3.5">
      <button
        type="button"
        onClick={onCancel}
        className="inline-flex h-10 cursor-pointer items-center rounded-sm border border-border px-3.5 font-mono text-xs uppercase tracking-widest text-fg-muted transition-colors hover:border-fg hover:text-fg"
      >
        Cancel
      </button>
      <button
        type="submit"
        disabled={disabled || submitting}
        className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-sm bg-fg px-4 font-mono text-xs uppercase tracking-widest text-bg transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
      >
        {submitting ? (
          <>
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            {submittingLabel}
          </>
        ) : (
          label
        )}
      </button>
    </div>
  )
}
