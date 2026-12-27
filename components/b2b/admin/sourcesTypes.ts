/** Mirrors backend/src/domains/platformSources/sources.types.ts. */
export type SourceResult<T> =
  | { status: 'not_configured'; missing: string[] }
  | { status: 'error'; message: string }
  | { status: 'ok'; data: T }

export interface Counted {
  name: string
  value: number
}
export interface StoreDownloads {
  from: string
  to: string
  total: number
  byCountry: Counted[]
  note: string | null
}
export interface WebTraffic {
  from: string
  to: string
  visitors: number
  byReferrer: Counted[]
  byCountry: Counted[]
  byCampaign: Counted[]
}
export interface SearchRow {
  name: string
  clicks: number
  impressions: number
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
