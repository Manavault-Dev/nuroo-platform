/**
 * What people search for in Google before they open the site: queries, countries and pages,
 * with clicks, impressions and average position. Read with the server's own Google identity,
 * added to the property in Search Console. Google publishes the data two or three days late.
 */
import { addDays } from '../platformMetrics/days.js'
import { SourceError, type Fetch, type SearchRow, type SearchTraffic } from './sources.types.js'

export const SEARCH_CONSOLE_SCOPE = 'https://www.googleapis.com/auth/webmasters.readonly'
const API = 'https://www.googleapis.com/webmasters/v3/sites'
const LAG_DAYS = 3

/** Search Console names countries with three lower-case letters; the admin pages use two. */
const ALPHA3: Record<string, string> = {
  kgz: 'KG',
  kaz: 'KZ',
  uzb: 'UZ',
  tjk: 'TJ',
  tkm: 'TM',
  rus: 'RU',
  blr: 'BY',
  ukr: 'UA',
  aze: 'AZ',
  arm: 'AM',
  geo: 'GE',
  tur: 'TR',
  are: 'AE',
  sau: 'SA',
  deu: 'DE',
  fra: 'FR',
  gbr: 'GB',
  usa: 'US',
  can: 'CA',
  chn: 'CN',
  kor: 'KR',
  jpn: 'JP',
  ind: 'IN',
  pak: 'PK',
  afg: 'AF',
  irn: 'IR',
  pol: 'PL',
  ita: 'IT',
  esp: 'ES',
  nld: 'NL',
  cze: 'CZ',
  ltu: 'LT',
  lva: 'LV',
  est: 'EE',
  isr: 'IL',
  egy: 'EG',
  bra: 'BR',
  mex: 'MX',
  idn: 'ID',
  vnm: 'VN',
  tha: 'TH',
  mys: 'MY',
  sgp: 'SG',
  mng: 'MN',
  kwt: 'KW',
  qat: 'QA',
  omn: 'OM',
  bhr: 'BH',
  cyp: 'CY',
  grc: 'GR',
  bgr: 'BG',
  rou: 'RO',
  mda: 'MD',
  srb: 'RS',
  hun: 'HU',
  aut: 'AT',
  che: 'CH',
  bel: 'BE',
  swe: 'SE',
  nor: 'NO',
  fin: 'FI',
  dnk: 'DK',
  irl: 'IE',
  prt: 'PT',
  aus: 'AU',
  nzl: 'NZ',
  zaf: 'ZA',
  nga: 'NG',
  ken: 'KE',
}
const ROWS = 20

interface QueryResponse {
  rows?: { keys?: string[]; clicks?: number; impressions?: number; position?: number }[]
}

async function query(
  site: string,
  token: string,
  range: { from: string; to: string },
  dimension: 'query' | 'country' | 'page' | null,
  fetcher: Fetch
): Promise<SearchRow[]> {
  const res = await fetcher(`${API}/${encodeURIComponent(site)}/searchAnalytics/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      startDate: range.from,
      endDate: range.to,
      ...(dimension ? { dimensions: [dimension], rowLimit: ROWS } : {}),
    }),
  })
  if (res.status === 401 || res.status === 403) {
    throw new SourceError(
      `Search Console refused access (HTTP ${res.status}). Add the server's Google account as a user of ${site} in Search Console, and check the property name (domain properties start with "sc-domain:").`
    )
  }
  if (!res.ok) {
    const detail = (await res.text().catch(() => '')).slice(0, 200)
    throw new SourceError(`Search Console answered HTTP ${res.status}. ${detail}`.trim())
  }
  const { rows = [] } = (await res.json()) as QueryResponse
  return rows.map((r) => ({
    name: dimension ? (r.keys?.[0] ?? '') : 'all',
    clicks: r.clicks ?? 0,
    impressions: r.impressions ?? 0,
    position: Math.round((r.position ?? 0) * 10) / 10,
  }))
}

export async function fetchSearchTraffic(
  site: string,
  range: { from: string; to: string },
  today: string,
  token: string,
  fetcher: Fetch = fetch
): Promise<SearchTraffic> {
  const latest = addDays(today, -LAG_DAYS)
  const to = range.to < latest ? range.to : latest
  const from = range.from <= to ? range.from : to
  const period = { from, to }
  const [total, queries, countries, pages] = await Promise.all([
    query(site, token, period, null, fetcher),
    query(site, token, period, 'query', fetcher),
    query(site, token, period, 'country', fetcher),
    query(site, token, period, 'page', fetcher),
  ])
  return {
    from,
    to,
    clicks: total[0]?.clicks ?? 0,
    impressions: total[0]?.impressions ?? 0,
    queries,
    countries: countries.map((c) => ({
      ...c,
      name: ALPHA3[c.name.toLowerCase()] ?? c.name.toUpperCase(),
    })),
    pages,
    note: `Google показывает данные с задержкой ${LAG_DAYS} дня и только самые заметные строки; редкие запросы скрыты.`,
  }
}
