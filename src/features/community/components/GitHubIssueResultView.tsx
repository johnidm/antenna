import { Check, ExternalLink } from 'lucide-react'
import type { GitHubIssueSubmissionResult } from '@/domain/github-issues'

type SuccessResult = Extract<GitHubIssueSubmissionResult, { ok: true }>

type GitHubIssueResultViewProps = {
  result: SuccessResult
  submittedTitle: string
  submittedMessage: string
  prefillMessage: string
  onClose: () => void
}

export function GitHubIssueResultView({
  result,
  submittedTitle,
  submittedMessage,
  prefillMessage,
  onClose,
}: GitHubIssueResultViewProps) {
  if (result.mode === 'prefill') {
    return (
      <div className="space-y-4">
        <div className="rounded-md border border-border bg-surface-2 p-4">
          <p className="font-mono text-xs font-semibold uppercase tracking-wider text-fg">
            Send via GitHub
          </p>
          <p className="mt-1.5 text-sm leading-relaxed text-fg-muted">{prefillMessage}</p>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 cursor-pointer items-center rounded-sm border border-border px-3.5 font-mono text-xs uppercase tracking-widest text-fg-muted transition-colors hover:border-fg hover:text-fg"
          >
            Close
          </button>
          <a
            href={result.issueUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-10 items-center gap-2 rounded-sm bg-fg px-4 font-mono text-xs uppercase tracking-widest text-bg transition-opacity hover:opacity-90"
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            Continue on GitHub
          </a>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div
        role="status"
        aria-live="polite"
        className="flex items-start gap-3 rounded-md border border-border bg-surface-2 p-4"
      >
        <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-fg text-bg">
          <Check className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-mono text-xs font-semibold uppercase tracking-wider text-fg">
            {submittedTitle}
          </p>
          <p className="mt-1 text-sm leading-relaxed text-fg-muted">{submittedMessage}</p>
          <a
            href={result.issueUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2.5 inline-flex items-center gap-1.5 font-mono text-xs text-fg underline underline-offset-4 transition-opacity hover:opacity-80"
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            View issue #{result.issueNumber} on GitHub
          </a>
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex h-10 cursor-pointer items-center rounded-sm bg-fg px-4 font-mono text-xs uppercase tracking-widest text-bg transition-opacity hover:opacity-90"
        >
          Done
        </button>
      </div>
    </div>
  )
}
