import { describe, expect, it } from 'vitest'
import {
  formatSuggestionIssueBody,
  formatSuggestionIssueTitle,
  MAX_SUGGESTION_LENGTH,
  validateSuggestionInput,
} from '@/domain/suggestion'

describe('validateSuggestionInput', () => {
  it('trims valid messages, preserves newlines, and strips control characters', () => {
    const result = validateSuggestionInput({
      message: '  Add a sleep timer\nWould love 15/30/60 min presets \u0000 ',
    })

    expect(result).toEqual({
      message: 'Add a sleep timer\nWould love 15/30/60 min presets',
    })
  })

  it('truncates messages exceeding MAX_SUGGESTION_LENGTH', () => {
    const result = validateSuggestionInput({
      message: 'x'.repeat(MAX_SUGGESTION_LENGTH + 100),
    })
    expect(result.message).toHaveLength(MAX_SUGGESTION_LENGTH)
  })

  it('rejects invalid or blank payloads', () => {
    expect(() => validateSuggestionInput(null)).toThrow('Invalid suggestion input')
    expect(() => validateSuggestionInput({ message: 123 })).toThrow('Invalid suggestion message')
    expect(() => validateSuggestionInput({ message: '   \n\t  ' })).toThrow(
      'Suggestion message is required',
    )
  })
})

describe('suggestion GitHub issue formatting', () => {
  it('uses the first non-empty line for the title and truncates long lines', () => {
    expect(formatSuggestionIssueTitle('\n\nAdd sleep timer\nMore details here')).toBe(
      '[Suggestion] Add sleep timer',
    )

    const longTitle = formatSuggestionIssueTitle('a'.repeat(100))
    expect(longTitle).toMatch(/^\[Suggestion\] a+…$/)
    expect(longTitle.length).toBeLessThanOrEqual('[Suggestion] '.length + 73)
  })

  it('formats a sanitized Markdown blockquote body', () => {
    const body = formatSuggestionIssueBody(
      { message: 'Line 1\n<script>alert(1)</script>' },
      '2026-12-06T19:50:00.000Z',
    )

    expect(body).toContain('### Community Suggestion')
    expect(body).toContain('> Line 1')
    expect(body).toContain('> &lt;script&gt;alert(1)&lt;/script&gt;')
    expect(body).toContain('**Submitted At:** 2026-12-06T19:50:00.000Z')
  })
})
