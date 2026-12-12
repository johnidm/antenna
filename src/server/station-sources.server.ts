import { extractUrls } from '@/domain/station-extraction'
import { type SafeFetchResult, safeFetch } from '@/server/safe-fetch.server'

const MAX_FETCHED_URLS = 2
const MAX_PAGE_TEXT = 6000
const MAX_PLAYLIST_TEXT = 1000
const MAX_LINKS = 30
const MAX_HEADER_VALUE = 200

const STREAM_LIKE = /\.(mp3|aac|ogg|opus|flac|m3u8?|pls)(\?|$)|stream|listen|live|radio\/|:\d{4,5}/i

function stripComments(html: string): string {
  const [first, ...rest] = html.split('<!--')
  return rest.reduce((out, part) => {
    const end = part.indexOf('-->')
    return end === -1 ? out : `${out} ${part.slice(end + 3)}`
  }, first)
}

/** Removes `<tag>…</tag>` blocks in one pass; a regex would be quadratic on unclosed tags. */
function stripBlocks(html: string, tag: string): string {
  const lower = html.toLowerCase()
  let out = ''
  let from = 0
  for (;;) {
    const start = lower.indexOf(`<${tag}`, from)
    if (start === -1) return out + html.slice(from)
    out += `${html.slice(from, start)} `
    const end = lower.indexOf(`</${tag}`, start)
    if (end === -1) return out
    from = end
    const close = lower.indexOf('>', end)
    from = close === -1 ? html.length : close + 1
  }
}

function decodeEntities(text: string): string {
  return text
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
}

function readAttributes(tag: string): Record<string, string> {
  const attributes: Record<string, string> = {}
  for (const match of tag.matchAll(/\s([a-z][\w:-]{0,40})\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) {
    attributes[match[1].toLowerCase()] = decodeEntities(match[2] ?? match[3] ?? '')
  }
  return attributes
}

function absoluteUrl(raw: string | undefined, base: string): string | null {
  if (!raw) return null
  try {
    const url = new URL(raw.trim(), base)
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null
  } catch {
    return null
  }
}

function digestPage(html: string, pageUrl: string): string {
  const facts: string[] = []
  const links = new Set<string>()
  const addLink = (raw: string | undefined) => {
    const url = absoluteUrl(raw, pageUrl)
    if (url && links.size < MAX_LINKS) links.add(url)
  }

  const title = /<title[^<>]{0,200}>([^<]{0,300})/i.exec(html)?.[1]
  if (title) facts.push(`Title: ${decodeEntities(title).trim()}`)

  for (const [tag] of html.matchAll(/<(?:meta|link|audio|source|a)\b[^<>]{0,2000}>/gi)) {
    const attributes = readAttributes(tag)
    const kind = tag.slice(1, 5).toLowerCase()
    if (kind === 'meta') {
      const key = attributes.property ?? attributes.name ?? ''
      if (/^(description|og:(title|description|site_name|image|url|audio))$/i.test(key)) {
        facts.push(`${key}: ${(attributes.content ?? '').slice(0, 300)}`)
      }
    } else if (kind === 'link') {
      if (/icon/i.test(attributes.rel ?? '')) {
        const url = absoluteUrl(attributes.href, pageUrl)
        if (url) facts.push(`Icon: ${url}`)
      }
    } else if (kind.startsWith('a') && kind !== 'audi') {
      if (STREAM_LIKE.test(attributes.href ?? '')) addLink(attributes.href)
    } else {
      addLink(attributes.src)
    }
  }

  // Players often keep the stream address inside a script.
  for (const [url] of html.replaceAll('\\/', '/').matchAll(/https?:\/\/[^\s"'<>\\]{1,500}/g)) {
    if (STREAM_LIKE.test(url)) addLink(url)
  }

  const text = decodeEntities(
    stripComments(stripBlocks(stripBlocks(html, 'script'), 'style')).replace(/<[^<>]*>/g, ' '),
  )
    .replace(/\s+/g, ' ')
    .trim()

  return [
    ...facts,
    ...(links.size > 0 ? [`Possible stream links:\n${[...links].join('\n')}`] : []),
    `Page text: ${text.slice(0, MAX_PAGE_TEXT)}`,
  ].join('\n')
}

function digestResponse(response: SafeFetchResult): string {
  if (response.isAudio) {
    const facts = [`This address is a live audio stream (${response.contentType}).`]
    for (const name of ['icy-name', 'icy-genre', 'icy-description', 'icy-url']) {
      const value = response.headers[name]
      // Node reads header bytes as latin1; stations usually send UTF-8.
      if (typeof value === 'string') {
        const text = Buffer.from(value, 'latin1').toString('utf-8')
        facts.push(`${name}: ${text.slice(0, MAX_HEADER_VALUE)}`)
      }
    }
    return facts.join('\n')
  }
  if (/html/i.test(response.contentType)) return digestPage(response.body, response.url)
  return `File content (${response.contentType}): ${response.body.slice(0, MAX_PLAYLIST_TEXT)}`
}

/** Fetches pages and describes each; unreadable ones are listed apart. */
export async function readStationPages(
  urls: readonly string[],
  fetchUrl: typeof safeFetch = safeFetch,
): Promise<{ sections: string[]; unreadableUrls: string[] }> {
  const responses = await Promise.all(urls.map((url) => fetchUrl(url)))

  const sections: string[] = []
  const unreadableUrls: string[] = []
  responses.forEach((response, index) => {
    if (!response) {
      unreadableUrls.push(urls[index])
      return
    }
    // Only the final address is named: search results often link through a redirector.
    sections.push(`Fetched from ${response.url}:\n${digestResponse(response)}`)
  })

  return { sections, unreadableUrls }
}

/** Reads the links in pasted content so the model can see what they point to. */
export async function gatherStationSources(
  content: string,
  fetchUrl: typeof safeFetch = safeFetch,
): Promise<{ sourceText: string; unreadableUrls: string[] }> {
  const urls = extractUrls(content).slice(0, MAX_FETCHED_URLS)
  const { sections, unreadableUrls } = await readStationPages(urls, fetchUrl)
  return {
    sourceText: [`Pasted by the user:\n${content}`, ...sections].join('\n\n'),
    unreadableUrls,
  }
}
