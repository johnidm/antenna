import { describe, expect, it } from 'vitest'
import { buildAboutFaq } from '@/features/about/faq'

describe('buildAboutFaq', () => {
  it('formats a known station count with a thousands separator and a plus', () => {
    const items = buildAboutFaq(34579)
    const stationsAnswer = items.find((item) => item.question.includes('How many'))?.answer
    expect(stationsAnswer).toContain('34,579+')
  })

  it('falls back to a vague count when the total is unknown', () => {
    const stationsAnswer = buildAboutFaq(0).find((item) =>
      item.question.includes('How many'),
    )?.answer
    expect(stationsAnswer).toContain('thousands of')
    expect(stationsAnswer).not.toContain('0+')
  })

  it('always answers the free, definition, and API questions', () => {
    const questions = buildAboutFaq(100).map((item) => item.question)
    expect(questions).toContain('What is Antenna?')
    expect(questions).toContain('Is Antenna free?')
    expect(questions).toContain('Does Antenna have an API?')
  })
})
