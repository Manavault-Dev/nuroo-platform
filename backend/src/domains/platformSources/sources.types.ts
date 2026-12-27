/**
 * What the platform admin reads from outside: downloads from the two stores, where website
 * visitors come from (Amplitude), and what people search for to find the site (Search Console).
 * Each source answers on its own, so one that is not set up, or is failing, never hides the rest.
 */
export type Fetch = typeof fetch

export type SourceResult<T> =
  | { status: 'not_configured'; missing: string[] }
  | { status: 'error'; message: string }
  | { status: 'ok'; data: T }

export interface Counted {
  /** ISO country code, a domain, a search query, a page… */
  name: string
  value: number
}

export interface StoreDownloads {
  from: string
  to: string
  total: number
  byCountry: Counted[]
  /** said out loud on the page when the store limits what it shows */
  note: string | null
}

export interface WebTraffic {
  from: string
  to: string
  /** distinct people who opened the website */
  visitors: number
  byReferrer: Counted[]
  byCountry: Counted[]
  byCampaign: Counted[]
}

export interface SearchRow {
  name: string
  clicks: number
  impressions: number
  /** average place in the results, 1 is the top */
  position: number
}

export interface SearchTraffic {
  from: string
  to: string
  clicks: number
  impressions: number
  queries: SearchRow[]
  countries: SearchRow[]
  pages: SearchRow[]
  note: string | null
}

export interface SourcesReport {
  generatedAt: string
  range: { from: string; to: string }
  appStore: SourceResult<StoreDownloads>
  googlePlay: SourceResult<StoreDownloads>
  web: SourceResult<WebTraffic>
  searchConsole: SourceResult<SearchTraffic>
}

/** A failure the admin can act on: what was asked, and what the other side answered. */
export class SourceError extends Error {}

export const sortCounted = (items: Counted[]): Counted[] =>
  [...items].sort((a, b) => b.value - a.value || a.name.localeCompare(b.name))
