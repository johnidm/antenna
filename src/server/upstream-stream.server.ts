import { lookup as dnsLookup } from 'node:dns'
import http, { type IncomingMessage } from 'node:http'
import https from 'node:https'
import { BlockList, isIP, type LookupFunction } from 'node:net'
import { isSafePublicStreamUrl } from '@/server/icy.server'

const USER_AGENT = 'Antenna/1.0'
const CONNECT_TIMEOUT_MS = 10_000
const IDLE_TIMEOUT_MS = 30_000
const MAX_REDIRECTS = 3
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308])

const blockedIpv4 = new BlockList()
for (const [network, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['224.0.0.0', 3],
] as const) {
  blockedIpv4.addSubnet(network, prefix, 'ipv4')
}

// Only global unicast is routable; 6to4 and Teredo inside it can embed private IPv4 addresses.
const globalIpv6 = new BlockList()
globalIpv6.addSubnet('2000::', 3, 'ipv6')
const tunnelledIpv6 = new BlockList()
tunnelledIpv6.addSubnet('2002::', 16, 'ipv6')
tunnelledIpv6.addSubnet('2001::', 32, 'ipv6')

export function isPublicAddress(address: string): boolean {
  const family = isIP(address)
  if (family === 4) return !blockedIpv4.check(address, 'ipv4')
  if (family === 6) {
    return globalIpv6.check(address, 'ipv6') && !tunnelledIpv6.check(address, 'ipv6')
  }
  return false
}

export type OpenUpstreamOptions = {
  signal: AbortSignal
  connectTimeoutMs?: number
  idleTimeoutMs?: number
  /** Overridable so tests can reach a loopback server. */
  isAllowedAddress?: (address: string) => boolean
  resolveUrl?: (url: string) => URL | null
}

/** Validates the addresses the socket will really connect to, which also defeats DNS rebinding. */
function createSafeLookup(isAllowedAddress: (address: string) => boolean): LookupFunction {
  return (hostname, options, callback) => {
    dnsLookup(hostname, { ...options, all: true }, (error, addresses) => {
      if (error) {
        callback(error, '', 0)
        return
      }
      if (addresses.length === 0 || addresses.some((a) => !isAllowedAddress(a.address))) {
        callback(new Error('Upstream resolves to a non-public address'), '', 0)
        return
      }
      if (options.all) {
        callback(null, addresses)
      } else {
        callback(null, addresses[0].address, addresses[0].family)
      }
    })
  }
}

function requestOnce(
  url: URL,
  {
    signal,
    isAllowedAddress,
    connectTimeoutMs,
    idleTimeoutMs,
  }: Required<
    Pick<OpenUpstreamOptions, 'signal' | 'isAllowedAddress' | 'connectTimeoutMs' | 'idleTimeoutMs'>
  >,
): Promise<IncomingMessage> {
  return new Promise((resolve, reject) => {
    // Sockets skip `lookup` for IP literals, so check those here.
    const host = url.hostname.replace(/^\[|\]$/g, '')
    if (isIP(host) && !isAllowedAddress(host)) {
      reject(new Error('Upstream is a non-public address'))
      return
    }

    const client = url.protocol === 'https:' ? https : http
    const request = client.get(url, {
      agent: false,
      headers: { 'User-Agent': USER_AGENT, Accept: '*/*' },
      lookup: createSafeLookup(isAllowedAddress),
      signal,
    })
    const connectTimer = setTimeout(() => {
      request.destroy(new Error('Upstream timed out'))
    }, connectTimeoutMs)

    request.on('response', (response) => {
      clearTimeout(connectTimer)
      // Fires when the station goes silent, or when a listener stops reading for this long.
      request.setTimeout(idleTimeoutMs, () => response.destroy())
      resolve(response)
    })
    // Stays attached for the stream's lifetime so a late socket error cannot crash the process.
    request.on('error', (error) => {
      clearTimeout(connectTimer)
      reject(error)
    })
  })
}

/** Opens a station stream, following redirects and refusing to connect to non-public addresses. */
export async function openUpstream(
  streamUrl: string,
  options: OpenUpstreamOptions,
): Promise<IncomingMessage> {
  const resolveUrl = options.resolveUrl ?? isSafePublicStreamUrl
  const requestOptions = {
    signal: options.signal,
    isAllowedAddress: options.isAllowedAddress ?? isPublicAddress,
    connectTimeoutMs: options.connectTimeoutMs ?? CONNECT_TIMEOUT_MS,
    idleTimeoutMs: options.idleTimeoutMs ?? IDLE_TIMEOUT_MS,
  }

  let target = streamUrl
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const url = resolveUrl(target)
    if (!url) throw new Error('Unsafe upstream URL')

    const response = await requestOnce(url, requestOptions)
    if (!REDIRECT_STATUSES.has(response.statusCode ?? 0)) return response

    const { location } = response.headers
    response.on('error', () => {})
    response.destroy()
    if (!location) throw new Error('Upstream redirect without a location')
    target = new URL(location, url).href
  }
  throw new Error('Too many upstream redirects')
}
