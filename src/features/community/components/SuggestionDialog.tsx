import { MessageSquarePlus } from 'lucide-react'
import { type FormEvent, useId, useState } from 'react'
import { ModalDialog } from '@/components/ui/ModalDialog'
import { MAX_SUGGESTION_LENGTH } from '@/domain/suggestion'
import { FormError } from '@/features/community/components/FormError'
import { GitHubIssueResultView } from '@/features/community/components/GitHubIssueResultView'
import { SubmissionActions } from '@/features/community/components/SubmissionActions'
import { useSubmission } from '@/features/community/useSubmission'
import { submitSuggestion } from '@/functions/community.functions'

type SuggestionDialogProps = {
  onClose: () => void
}

export function SuggestionDialog({ onClose }: SuggestionDialogProps) {
  const messageId = useId()
  const [message, setMessage] = useState('')
  const { submitting, errorMessage, result, submit, clearError } = useSubmission(
    'Could not send your suggestion right now. Please try again.',
  )

  const canSubmit = message.trim().length > 0

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!canSubmit || submitting) return

    await submit(() =>
      submitSuggestion({
        data: { message: message.trim() },
      }),
    )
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
                clearError()
              }}
              placeholder="Share a feature idea, feedback, or anything you'd like to see on Antenna..."
              className="w-full resize-none rounded-md border border-border bg-surface px-3 py-2 text-base text-fg placeholder:text-fg-muted/70 focus:border-fg focus:outline-none sm:text-sm"
            />
          </div>

          {errorMessage && <FormError message={errorMessage} />}

          <SubmissionActions
            label="Send suggestion"
            submittingLabel="Sending..."
            submitting={submitting}
            disabled={!canSubmit}
            onCancel={onClose}
          />
        </form>
      )}
    </ModalDialog>
  )
}
