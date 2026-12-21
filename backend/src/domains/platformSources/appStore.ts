/**
 * Downloads from the App Store, by country, from the Sales and Trends reports: one report a day,
 * a gzipped table. First-time downloads only: updates and re-downloads are not new people.
 * Apple leaves out countries with very few downloads (a privacy limit), so the total here can be
 * a little below the one in App Store Connect; the page says so.
 */
import { createSign } from 'node:crypto'
import { gunzipSync } from 'node:zlib'

import { addDays } from '../platformMetrics/days.js'
import { parseTable } from './delimited.js'
import { SourceError, sortCounted, type Fetch, type StoreDownloads } from './sources.types.js'

export interface AppStoreConfig {
  issuerId: string
  keyId: string
  privateKey: string
  vendorNumber: string
}

const API = 'https://api.appstoreconnect.apple.com/v1/salesReports'
/** The most days one request reads: a day is a request of its own. */
export const APP_STORE_MAX_DAYS = 31
/** Product types that are a first download: iPhone, universal, iPad. 7* are updates, 3* are re-downloads. */
const FIRST_DOWNLOAD = new Set(['1', '1F', '1T'])
const CONCURRENCY = 4

const b64url = (data: string | Buffer) => Buffer.from(data).toString('base64url')

/** A token Apple accepts for twenty minutes, signed with the team key (ES256). */
export function appStoreToken(config: AppStoreConfig, now = new Date()): string {
  const iat = Math.floor(now.getTime() / 1000)
  const head = b64url(JSON.stringify({ alg: 'ES256', kid: config.keyId, typ: 'JWT' }))
  const body = b64url(
    JSON.stringify({ iss: config.issuerId, iat, exp: iat + 15 * 60, aud: 'appstoreconnect-v1' })
  )
  const key = config.privateKey.replace(/\\n/g, '\n')
  const signature = createSign('SHA256')
    .update(`${head}.${body}`)
    .sign({ key, dsaEncoding: 'ieee-p1363' })
  return `${head}.${body}.${b64url(signature)}`
}

/** Units of first-time downloads by country in one daily report. */
export function downloadsInReport(tsv: string): Map<string, number> {
  const byCountry = new Map<string, number>()
  for (const row of parseTable(tsv, '\t')) {
    if (!FIRST_DOWNLOAD.has((row['Product Type Identifier'] ?? '').trim())) continue
    const country = (row['Country Code'] ?? '').trim().toUpperCase()
    const units = Number((row['Units'] ?? '').trim())
    if (!/^[A-Z]{2}$/.test(country) || !Number.isFinite(units)) continue
    byCountry.set(country, (byCountry.get(country) ?? 0) + units)
  }
  return byCountry
}

async function dayReport(
  config: AppStoreConfig,
  token: string,
  day: string,
  fetcher: Fetch
): Promise<string | null> {
  // Apple asks for version 1_1 on some report kinds and 1_0 on others: try the newer first.
  for (const version of ['1_1', '1_0']) {
    const qs = new URLSearchParams({
      'filter[frequency]': 'DAILY',
      'filter[reportType]': 'SALES',
      'filter[reportSubType]': 'SUMMARY',
      'filter[vendorNumber]': config.vendorNumber,
      'filter[reportDate]': day,
      'filter[version]': version,
    })
    const res = await fetcher(`${API}?${qs}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/a-gzip' },
    })
    // No report for the day: nothing was sold or it is not ready yet.
    if (res.status === 404) return null
    if (res.status === 400 && version === '1_1') continue
    if (res.status === 401 || res.status === 403) {
      throw new SourceError(
        'App Store Connect refused the key (HTTP ' +
          `${res.status}). Check that it is a team key with the "Sales and Reports" role and that the issuer ID, key ID and vendor number are right.`
      )
    }
    if (!res.ok) {
      const detail = (await res.text().catch(() => '')).slice(0, 200)
      throw new SourceError(`App Store Connect answered HTTP ${res.status}. ${detail}`.trim())
    }
    const raw = Buffer.from(await res.arrayBuffer())
    try {
      return gunzipSync(raw).toString('utf8')
    } catch {
      return raw.toString('utf8')
    }
  }
  return null
}

export async function fetchAppStoreDownloads(
  config: AppStoreConfig,
  range: { from: string; to: string },
  today: string,
  fetcher: Fetch = fetch,
  now = new Date()
): Promise<StoreDownloads> {
  // Reports are made after the day ends in Apple's time: today's is never there.
  const last = range.to < today ? range.to : addDays(today, -1)
  let first = range.from
  let note: string | null =
    'Apple не показывает страны с очень малым числом скачиваний, поэтому сумма может быть чуть меньше, чем в App Store Connect.'
  if (addDays(last, -(APP_STORE_MAX_DAYS - 1)) > first) {
    first = addDays(last, -(APP_STORE_MAX_DAYS - 1))
    note += ` Показаны последние ${APP_STORE_MAX_DAYS} дней периода.`
  }
  const days: string[] = []
  for (let d = first; d <= last; d = addDays(d, 1)) days.push(d)

  const token = appStoreToken(config, now)
  const totals = new Map<string, number>()
  for (let i = 0; i < days.length; i += CONCURRENCY) {
    const reports = await Promise.all(
      days.slice(i, i + CONCURRENCY).map((day) => dayReport(config, token, day, fetcher))
    )
    for (const tsv of reports) {
      if (!tsv) continue
      for (const [country, units] of downloadsInReport(tsv)) {
        totals.set(country, (totals.get(country) ?? 0) + units)
      }
    }
  }
  const byCountry = sortCounted([...totals].map(([name, value]) => ({ name, value })))
  return {
    from: first,
    to: last,
    total: byCountry.reduce((sum, c) => sum + c.value, 0),
    byCountry,
    note,
  }
}
