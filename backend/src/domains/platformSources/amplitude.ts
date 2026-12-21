/**
 * Where website visitors come from, from Amplitude's Dashboard REST API: distinct people who
 * opened the website (the web app), by the site they came from, by country and by campaign tag.
 * Amplitude records these itself (autocapture on the site).
 */
import {
  SourceError,
  sortCounted,
  type Counted,
  type Fetch,
  type WebTraffic,
} from './sources.types.js'

export interface AmplitudeConfig {
  apiKey: string
  secretKey: string
  region: 'us' | 'eu'
}

const HOSTS = { us: 'https://amplitude.com', eu: 'https://analytics.eu.amplitude.com' }
const NONE = '(не определено)'
const DIRECT = 'Прямой заход'
const dash = (day: string) => day.replaceAll('-', '')

interface Segmentation {
  data?: {
    seriesCollapsed?: { value?: number }[][]
    seriesLabels?: (string | [number, string])[]
    series?: number[][]
  }
}

/** What Amplitude writes for "this property was never set". */
const EMPTY_LABELS = new Set(['', '(none)', 'EMPTY', '$null', 'null', 'undefined'])

const labelOf = (l: string | [number, string] | undefined): string => {
  const text = Array.isArray(l) ? l[1] : l
  return text === undefined || EMPTY_LABELS.has(String(text)) ? NONE : String(text)
}

/** Distinct people over the whole range, optionally split by a user property; web only. */
async function uniques(
  config: AmplitudeConfig,
  range: { from: string; to: string },
  groupBy: string | null,
  fetcher: Fetch
): Promise<Counted[]> {
  const event = {
    event_type: '_active',
    ...(groupBy ? { group_by: [{ type: 'user', value: groupBy }] } : {}),
  }
  const qs = new URLSearchParams({
    e: JSON.stringify(event),
    s: JSON.stringify([{ prop: 'platform', op: 'is', values: ['Web'] }]),
    m: 'uniques',
    i: '1',
    start: dash(range.from),
    end: dash(range.to),
    limit: '25',
  })
  const res = await fetcher(`${HOSTS[config.region]}/api/2/events/segmentation?${qs}`, {
    headers: {
      Authorization: `Basic ${Buffer.from(`${config.apiKey}:${config.secretKey}`).toString('base64')}`,
    },
  })
  if (res.status === 401 || res.status === 403) {
    throw new SourceError(
      `Amplitude refused the keys (HTTP ${res.status}). Check the API key and secret key, and that the region (US or EU) matches the project.`
    )
  }
  if (res.status === 429)
    throw new SourceError('Amplitude asked to slow down (HTTP 429); try again in a minute.')
  if (!res.ok) {
    const detail = (await res.text().catch(() => '')).slice(0, 200)
    throw new SourceError(`Amplitude answered HTTP ${res.status}. ${detail}`.trim())
  }
  const { data } = (await res.json()) as Segmentation
  const labels = data?.seriesLabels ?? []
  const collapsed = data?.seriesCollapsed
  const out: Counted[] = []
  const count = Math.max(labels.length, collapsed?.length ?? 0, data?.series?.length ?? 0)
  for (let i = 0; i < count; i++) {
    // The collapsed figure is distinct people over the whole range; the daily sum is a fallback.
    const value =
      collapsed?.[i]?.[0]?.value ?? (data?.series?.[i] ?? []).reduce((s, v) => s + (v || 0), 0)
    out.push({ name: groupBy ? labelOf(labels[i]) : 'all', value: Number(value) || 0 })
  }
  return out
}

/** The same site written two ways is one site; none is a direct visit. */
function tidyReferrers(rows: Counted[]): Counted[] {
  const merged = new Map<string, number>()
  for (const r of rows) {
    const name =
      r.name === NONE || r.name === '$direct' ? DIRECT : r.name.replace(/^www\./i, '').toLowerCase()
    merged.set(name, (merged.get(name) ?? 0) + r.value)
  }
  return sortCounted([...merged].map(([name, value]) => ({ name, value })))
}

export async function fetchWebTraffic(
  config: AmplitudeConfig,
  range: { from: string; to: string },
  fetcher: Fetch = fetch
): Promise<WebTraffic> {
  const [all, referrers, countries, campaigns] = await Promise.all([
    uniques(config, range, null, fetcher),
    uniques(config, range, 'initial_referring_domain', fetcher),
    uniques(config, range, 'country', fetcher),
    uniques(config, range, 'initial_utm_source', fetcher),
  ])
  return {
    from: range.from,
    to: range.to,
    visitors: all[0]?.value ?? 0,
    byReferrer: tidyReferrers(referrers),
    byCountry: sortCounted(countries.filter((c) => c.name !== NONE)),
    byCampaign: sortCounted(campaigns.filter((c) => c.name !== NONE)),
  }
}
