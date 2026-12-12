/**
 * @vitest-environment jsdom
 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { GitHubIssueSubmissionResult } from '@/domain/github-issues'
import { useSubmission } from '@/features/community/useSubmission'

const sent: GitHubIssueSubmissionResult = {
  ok: true,
  mode: 'prefill',
  issueUrl: 'https://github.com/johnidm/antenna/issues/new',
}

let submission: ReturnType<typeof useSubmission>

function Harness() {
  submission = useSubmission('Could not send.')
  return null
}

describe('useSubmission', () => {
  let root: Root

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    root = createRoot(document.createElement('div'))
    act(() => {
      root.render(<Harness />)
    })
  })

  afterEach(() => {
    act(() => {
      root.unmount()
    })
  })

  it('sends once while a send is already in flight', async () => {
    let resolve: (value: GitHubIssueSubmissionResult) => void = () => {}
    const send = vi.fn(
      () =>
        new Promise<GitHubIssueSubmissionResult>((done) => {
          resolve = done
        }),
    )

    act(() => {
      void submission.submit(send)
      void submission.submit(send)
    })
    expect(send).toHaveBeenCalledTimes(1)
    expect(submission.submitting).toBe(true)

    await act(async () => resolve(sent))
    expect(submission.submitting).toBe(false)
    expect(submission.result).toEqual(sent)
  })

  it('shows the returned error, and can send again', async () => {
    await act(() =>
      submission.submit(async () => ({ ok: false, reason: 'error', error: 'Try later.' })),
    )
    expect(submission.errorMessage).toBe('Try later.')
    expect(submission.result).toBeNull()

    await act(() => submission.submit(async () => sent))
    expect(submission.errorMessage).toBeNull()
    expect(submission.result).toEqual(sent)
  })

  it('shows the failure message when sending throws', async () => {
    await act(() =>
      submission.submit(async () => {
        throw new Error('network')
      }),
    )
    expect(submission.errorMessage).toBe('Could not send.')
  })
})
