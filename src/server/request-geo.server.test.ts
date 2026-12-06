import { describe, expect, it } from 'vitest'
import { resolveCountryCodeFromHeaders } from '@/server/request-geo.server'

function netlifyGeoHeader(payload: unknown): string {
  return Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64')
}

describe('resolveCountryCodeFromHeaders', () => {
  it('resolves from a valid Netlify x-nf-geo header', () => {
    const headers = new Headers({
      'x-nf-geo': netlifyGeoHeader({ country: { code: 'br' } }),
    })
    expect(resolveCountryCodeFromHeaders(headers)).toBe('BR')
  })

  it('ignores a malformed x-nf-geo header', () => {
    const headers = new Headers({ 'x-nf-geo': 'not-base64-json' })
    expect(resolveCountryCodeFromHeaders(headers)).toBeNull()
  })

  it('ignores an x-nf-geo header missing country.code', () => {
    const headers = new Headers({ 'x-nf-geo': netlifyGeoHeader({ city: 'Rio' }) })
    expect(resolveCountryCodeFromHeaders(headers)).toBeNull()
  })

  it('falls back to a valid cf-ipcountry header', () => {
    const headers = new Headers({ 'cf-ipcountry': 'fr' })
    expect(resolveCountryCodeFromHeaders(headers)).toBe('FR')
  })

  it('ignores the unknown cf-ipcountry sentinel "XX"', () => {
    const headers = new Headers({ 'cf-ipcountry': 'XX' })
    expect(resolveCountryCodeFromHeaders(headers)).toBeNull()
  })

  it('returns null when no geo headers are present', () => {
    expect(resolveCountryCodeFromHeaders(new Headers())).toBeNull()
  })

  it('prefers the Netlify geo header over cf-ipcountry when both are present', () => {
    const headers = new Headers({
      'x-nf-geo': netlifyGeoHeader({ country: { code: 'br' } }),
      'cf-ipcountry': 'fr',
    })
    expect(resolveCountryCodeFromHeaders(headers)).toBe('BR')
  })

  it('falls back to the region subtag of the highest-quality Accept-Language locale', () => {
    const headers = new Headers({ 'accept-language': 'en;q=0.8,pt-BR;q=0.9,fr-FR;q=0.5' })
    expect(resolveCountryCodeFromHeaders(headers)).toBe('BR')
  })

  it('skips Accept-Language locales without a region subtag before finding one that has it', () => {
    const headers = new Headers({ 'accept-language': 'en-US;q=0.9,es;q=0.8' })
    expect(resolveCountryCodeFromHeaders(headers)).toBe('US')
  })

  it('defaults an Accept-Language entry with no q= to quality 1', () => {
    const headers = new Headers({ 'accept-language': 'fr;q=0.9,de-DE' })
    expect(resolveCountryCodeFromHeaders(headers)).toBe('DE')
  })

  it('returns null when Accept-Language has no region subtag at all', () => {
    const headers = new Headers({ 'accept-language': 'en,fr,es' })
    expect(resolveCountryCodeFromHeaders(headers)).toBeNull()
  })

  it('prefers CDN geo headers over Accept-Language when both are present', () => {
    const headers = new Headers({
      'cf-ipcountry': 'fr',
      'accept-language': 'pt-BR',
    })
    expect(resolveCountryCodeFromHeaders(headers)).toBe('FR')
  })
})
