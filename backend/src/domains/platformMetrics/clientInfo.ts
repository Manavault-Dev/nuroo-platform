/**
 * Where an account opens Nuroo from, in the two facts the founder needs and nothing more:
 * the country and the kind of device. The country comes from the caller's address on our own
 * server, from a database that ships with the package: no outside service is asked, and the
 * address itself is never stored, only the two-letter country code.
 */
import { createRequire } from 'node:module'
import type { FastifyRequest } from 'fastify'

export type Platform = 'ios' | 'android' | 'web' | 'other'
export const PLATFORMS: readonly Platform[] = ['ios', 'android', 'web', 'other']

export interface ClientInfo {
  /** ISO 3166-1 alpha-2, upper case; null when the address is private or unknown */
  country: string | null
  platform: Platform
}

type Lookup = (ip: string) => { country?: string } | null
let lookup: Lookup | null | undefined

/** Loaded on first use: the database is a few megabytes and most requests never need it. */
function loadLookup(): Lookup | null {
  if (lookup !== undefined) return lookup
  try {
    const geoip = createRequire(import.meta.url)('geoip-country') as { lookup: Lookup }
    lookup = (ip) => geoip.lookup(ip)
  } catch {
    lookup = null
  }
  return lookup
}

/** Test hook: replace the database lookup (null: no database). */
export function setCountryLookup(fn: Lookup | null | undefined): void {
  lookup = fn
}

const COUNTRY_RE = /^[A-Z]{2}$/

export function countryOfIp(ip: string | undefined | null): string | null {
  if (!ip) return null
  const address = ip.startsWith('::ffff:') ? ip.slice(7) : ip
  try {
    const code = loadLookup()?.(address)?.country
    return code && COUNTRY_RE.test(code) ? code : null
  } catch {
    return null
  }
}

/**
 * The app's requests carry the system's own network agent (CFNetwork on iOS, okhttp on Android);
 * a browser, including a phone's browser, says Mozilla. Neither carries the app's version.
 */
export function platformOfUserAgent(userAgent: string | string[] | undefined): Platform {
  const ua = (Array.isArray(userAgent) ? userAgent[0] : userAgent)?.slice(0, 300) ?? ''
  if (!ua) return 'other'
  if (/^Mozilla\//i.test(ua)) return 'web'
  if (/CFNetwork|Darwin/i.test(ua)) return 'ios'
  if (/okhttp|Dalvik/i.test(ua)) return 'android'
  return 'other'
}

export function clientOf(request: Pick<FastifyRequest, 'ip' | 'headers'>): ClientInfo {
  return {
    country: countryOfIp(request.ip),
    platform: platformOfUserAgent(request.headers['user-agent']),
  }
}
