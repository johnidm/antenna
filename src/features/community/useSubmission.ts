import { useRef, useState } from 'react'
import type { GitHubIssueSubmissionResult } from '@/domain/github-issues'

type SentSubmission = Extract<GitHubIssueSubmissionResult, { ok: true }>

/**
 * The life of one Submission form: sending, failed or sent.
 * `failureMessage` is shown when sending throws instead of returning an error.
 */
export function useSubmission(failureMessage: string) {
  const [submitting, setSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [result, setResult] = useState<SentSubmission | null>(null)
  const sending = useRef(false)

  const submit = async (send: () => Promise<GitHubIssueSubmissionResult>) => {
    if (sending.current) return
    sending.current = true
    setSubmitting(true)
    setErrorMessage(null)

    try {
      const response = await send()
      if (response.ok) setResult(response)
      else setErrorMessage(response.error)
    } catch {
      setErrorMessage(failureMessage)
    } finally {
      sending.current = false
      setSubmitting(false)
    }
  }

  return {
    submitting,
    errorMessage,
    result,
    submit,
    showError: (message: string) => setErrorMessage(message),
    clearError: () => setErrorMessage(null),
  }
}
