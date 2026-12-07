import { Loader2, MessageSquarePlus } from 'lucide-react'
import { type FormEvent, useId, useState } from 'react'
import { ModalDialog } from '@/components/ui/ModalDialog'
import type { GitHubIssueSubmissionResult } from '@/domain/github-issues'
import { MAX_SUGGESTION_LENGTH } from '@/domain/suggestion'
import { FormError } from '@/features/community/components/FormError'
import { GitHubIssueResultView } from '@/features/community/components/GitHubIssueResultView'
import { submitSuggestion } from '@/functions/community.functions'

type SuggestionDialogProps = {
  onClose: () => void
}

export function SuggestionDialog({ onClose }: SuggestionDialogProps) {
  const messageId = useId()
  const [message, setMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [result, setResult] = useState<Extract<GitHubIssueSubmissionResult, { ok: true }> | null>(
    null,
  )

  const canSubmit = message.trim().length > 0

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!canSubmit || submitting) return

    setSubmitting(true)
    setErrorMessage(null)

    try {
      const response = await submitSuggestion({
        data: { message: message.trim() },
      })

      if (!response.ok) {
        setErrorMessage(response.error)
        return
      }

      setResult(response)
    } catch {
      setErrorMessage('Could not send your suggestion right now. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <ModalDialog
      eyebrow={
        <>
          <MessageSquarePlus className="h-3 w-3" aria-hidden="true" />
          Feedback
        </>
      }
      title="Have a suggestion?"
      subtitle="Share an idea, request, or note — it goes straight to GitHub."
      closeAriaLabel="Close suggestion dialog"
      onClose={onClose}
    >
      {result ? (
        <GitHubIssueResultView
          result={result}
          submittedTitle="Suggestion sent"
          submittedMessage="Thanks for sharing your feedback. Your suggestion has been opened on GitHub."
          prefillMessage="Open the pre-filled GitHub issue below to send your suggestion."
          onClose={onClose}
        />
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label
                htmlFor={messageId}
                className="font-mono text-[11px] uppercase tracking-[0.2em] text-fg-muted"
              >
                Your suggestion
              </label>
              <span className="font-mono text-[10px] text-fg-muted">
                {message.length}/{MAX_SUGGESTION_LENGTH}
              </span>
            </div>
            <textarea
              id={messageId}
              name="message"
              rows={5}
              required
              maxLength={MAX_SUGGESTION_LENGTH}
              value={message}
              onChange={(e) => {
                setMessage(e.target.value)
                setErrorMessage(null)
              }}
              placeholder="Share a feature idea, feedback, or anything you'd like to see on Antenna..."
              className="w-full resize-none rounded-md border border-border bg-surface px-3 py-2 text-base text-fg placeholder:text-fg-muted/70 focus:border-fg focus:outline-none sm:text-sm"
            />
          </div>

          {errorMessage && <FormError message={errorMessage} />}

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3.5">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-10 cursor-pointer items-center rounded-sm border border-border px-3.5 font-mono text-xs uppercase tracking-widest text-fg-muted transition-colors hover:border-fg hover:text-fg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!canSubmit || submitting}
              className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-sm bg-fg px-4 font-mono text-xs uppercase tracking-widest text-bg transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  Sending...
                </>
              ) : (
                'Send suggestion'
              )}
            </button>
          </div>
        </form>
      )}
    </ModalDialog>
  )
}
