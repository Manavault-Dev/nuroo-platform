/**
 * Installs from Google Play, by country, from the monthly report files Play Console keeps in a
 * private Cloud Storage bucket: `stats/installs/installs_<package>_<YYYYMM>_country.csv`, in
 * UTF-16, one row a day for each country. Read with the server's own Google identity.
 */
import { addDays } from '../platformMetrics/days.js'
import { parseTable } from './delimited.js'
import { SourceError, sortCounted, type Fetch, type StoreDownloads } from './sources.types.js'

export interface GooglePlayConfig {
  bucket: string
  packageName: string
}

export const PLAY_SCOPE = 'https://www.googleapis.com/auth/devstorage.read_only'
const STORAGE = 'https://storage.googleapis.com/storage/v1/b'

/** Report files are UTF-16 with a byte-order mark; accept plain UTF-8 too. */
export function decodeReport(raw: Buffer): string {
  if (raw[0] === 0xff && raw[1] === 0xfe) return raw.subarray(2).toString('utf16le')
  if (raw[0] === 0xfe && raw[1] === 0xff) {
    const swapped = Buffer.from(raw.subarray(2))
    swapped.swap16()
    return swapped.toString('utf16le')
  }
  return raw.toString('utf8')
}

/** The months a range touches, as YYYYMM. */
export function monthsOf(range: { from: string; to: string }): string[] {
  const months: string[] = []
  let [y, m] = range.from.slice(0, 7).split('-').map(Number)
  const [ty, tm] = range.to.slice(0, 7).split('-').map(Number)
  while (y < ty || (y === ty && m <= tm)) {
    months.push(`${y}${String(m).padStart(2, '0')}`)
    if (m === 12) {
      y++
      m = 1
    } else m++
    if (months.length > 36) break
  }
  return months
}

/** Installs by country on the days inside the range. */
export function installsInReport(
  csv: string,
  range: { from: string; to: string }
): Map<string, number> {
  const byCountry = new Map<string, number>()
  for (const row of parseTable(csv, ',')) {
    const date = (row['Date'] ?? '').trim()
    if (date < range.from || date > range.to) continue
    const country = (row['Country'] ?? '').trim().toUpperCase()
    const value = Number((row['Daily Device Installs'] ?? row['Daily User Installs'] ?? '').trim())
    if (!/^[A-Z]{2}$/.test(country) || !Number.isFinite(value)) continue
    byCountry.set(country, (byCountry.get(country) ?? 0) + value)
  }
  return byCountry
}

export async function fetchGooglePlayInstalls(
  config: GooglePlayConfig,
  range: { from: string; to: string },
  today: string,
  token: string,
  fetcher: Fetch = fetch
): Promise<StoreDownloads> {
  const to = range.to < today ? range.to : today
  const totals = new Map<string, number>()
  let found = 0
  for (const month of monthsOf({ from: range.from, to })) {
    const object = `stats/installs/installs_${config.packageName}_${month}_country.csv`
    const res = await fetcher(
      `${STORAGE}/${encodeURIComponent(config.bucket)}/o/${encodeURIComponent(object)}?alt=media`,
      { headers: { Authorization: `Bearer ${token}` } }
    )
    if (res.status === 404) continue
    if (res.status === 401 || res.status === 403) {
      throw new SourceError(
        `Google Play reports refused access (HTTP ${res.status}). Invite the server's Google account to Play Console with "View app information" for all apps, and check the bucket name.`
      )
    }
    if (!res.ok) throw new SourceError(`Google Cloud Storage answered HTTP ${res.status}.`)
    found++
    const csv = decodeReport(Buffer.from(await res.arrayBuffer()))
    for (const [country, n] of installsInReport(csv, { from: range.from, to })) {
      totals.set(country, (totals.get(country) ?? 0) + n)
    }
  }
  if (found === 0) {
    throw new SourceError(
      `No install report for ${config.packageName} was found in the bucket. Check the package name and the bucket name; the files appear a day after Play collects the data.`
    )
  }
  const byCountry = sortCounted([...totals].map(([name, value]) => ({ name, value })))
  return {
    from: range.from,
    to: addDays(to, 0),
    total: byCountry.reduce((sum, c) => sum + c.value, 0),
    byCountry,
    note: 'Google Play считает установки на устройствах за день; данные приходят с задержкой в 1–2 дня.',
  }
}
