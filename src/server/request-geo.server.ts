import { COUNTRY_CODE_PATTERN } from '@/domain/station'

function isValidIsoCode(code: string): boolean {
  return COUNTRY_CODE_PATTERN.test(code) && code !== 'XX'
}

function resolveFromNetlifyGeoHeader(headers: Headers): string | null {
  const raw = headers.get('x-nf-geo')
  if (!raw) return null
  try {
    const decoded = Buffer.from(raw, 'base64').toString('utf-8')
    const parsed: unknown = JSON.parse(decoded)
    if (
      parsed !== null &&
      typeof parsed === 'object' &&
      'country' in parsed &&
      parsed.country !== null &&
      typeof parsed.country === 'object' &&
      'code' in parsed.country &&
      typeof parsed.country.code === 'string'
    ) {
      const code = parsed.country.code.toUpperCase()
      return isValidIsoCode(code) ? code : null
    }
    return null
  } catch {
    return null
  }
}

function resolveFromCloudflareHeader(headers: Headers): string | null {
  const raw = headers.get('cf-ipcountry')
  if (!raw) return null
  const code = raw.toUpperCase()
  return isValidIsoCode(code) ? code : null
}

function parseAcceptLanguageQuality(param: string): number | null {
  const match = param.trim().match(/^q=([\d.]+)$/)
  if (!match) return null
  const q = Number.parseFloat(match[1])
  return Number.isNaN(q) ? null : q
}

// Best-effort locale fallback: not a real location, but approximates it when
// no CDN geo header is available (local dev, self-hosted Docker). Picks the
// highest-quality locale that carries a region subtag, e.g. 'pt-BR' -> BR.
function resolveFromAcceptLanguage(headers: Headers): string | null {
  const raw = headers.get('accept-language')
  if (!raw) return null

  const locales = raw
    .split(',')
    .map((entry) => {
      const [tag, ...params] = entry.trim().split(';')
      let quality = 1
      for (const param of params) {
        const parsed = parseAcceptLanguageQuality(param)
        if (parsed !== null) quality = parsed
      }
      return { tag: tag.trim(), quality }
    })
    .filter((locale) => locale.tag && locale.tag !== '*')
    .sort((a, b) => b.quality - a.quality)

  for (const locale of locales) {
    const [, ...subtags] = locale.tag.split('-')
    for (const subtag of subtags) {
      if (!/^[A-Za-z]{2}$/.test(subtag)) continue
      const code = subtag.toUpperCase()
      if (isValidIsoCode(code)) return code
    }
  }

  return null
}

/**
 * Best-effort ISO 3166-1 alpha-2 country code for the current request.
 * Prefers CDN-provided geolocation headers; falls back to the browser's
 * Accept-Language region subtag (a locale preference, not a true location)
 * when no geo-aware proxy is in front of the deployment. Returns null when
 * nothing usable is present.
 */
export function resolveCountryCodeFromHeaders(headers: Headers): string | null {
  return (
    resolveFromNetlifyGeoHeader(headers) ??
    resolveFromCloudflareHeader(headers) ??
    resolveFromAcceptLanguage(headers)
  )
}
