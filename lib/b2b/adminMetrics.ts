/**
 * Small rules behind the founder's metrics pages: which days a preset covers, and how a long
 * run of days is grouped so a chart keeps readable bars.
 */
import { presetRange, type DayRange } from '@/lib/b2b/reportPeriod'

export type MetricsPreset =
  | 'last7'
  | 'last30'
  | 'last90'
  | 'thisMonth'
  | 'lastMonth'
  | 'thisQuarter'
  | 'thisYear'

export const METRICS_PRESETS: { id: MetricsPreset; label: string }[] = [
  { id: 'last7', label: '7 дней' },
  { id: 'last30', label: '30 дней' },
  { id: 'last90', label: '90 дней' },
  { id: 'thisMonth', label: 'Этот месяц' },
  { id: 'lastMonth', label: 'Прошлый месяц' },
  { id: 'thisQuarter', label: 'Квартал' },
  { id: 'thisYear', label: 'Год' },
]

/** The server's limit for one report. */
export const MAX_METRICS_DAYS = 1100

const pad = (n: number) => String(n).padStart(2, '0')
const localDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

export function metricsRange(preset: MetricsPreset, today: Date = new Date()): DayRange {
  if (preset === 'last7' || preset === 'last30' || preset === 'last90') {
    const days = preset === 'last7' ? 7 : preset === 'last30' ? 30 : 90
    const from = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (days - 1))
    return { from: localDay(from), to: localDay(today) }
  }
  return presetRange(preset, today)
}

export const daysIn = (range: DayRange): number =>
  Math.round(
    (Date.parse(`${range.to}T00:00:00Z`) - Date.parse(`${range.from}T00:00:00Z`)) / 864e5
  ) + 1

/** Both days real, in order, and not longer than the server accepts. */
export function isMetricsRange(range: DayRange): boolean {
  const ok = (v: string) =>
    /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`))
  return (
    ok(range.from) && ok(range.to) && range.from <= range.to && daysIn(range) <= MAX_METRICS_DAYS
  )
}

export type Bucket = 'day' | 'week' | 'month'

/** Days for a month or so, weeks up to half a year, months beyond. */
export const bucketFor = (days: number): Bucket =>
  days <= 45 ? 'day' : days <= 190 ? 'week' : 'month'

function mondayOf(day: string): string {
  const d = new Date(`${day}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7))
  return d.toISOString().slice(0, 10)
}

/** One bar of a chart: the first day of its group, how many days it holds, and the sums. */
export type DayGroup<K extends string> = { key: string; days: number } & Record<K, number>

/**
 * Sums day values into the bucket the range calls for. Each group is keyed by its first day
 * (the Monday of a week, the 1st of a month) and counts its days, so a caller can show a
 * daily average where a sum means nothing (people active on several days).
 */
export function groupDays<T extends { day: string }, K extends keyof T & string>(
  days: T[],
  keys: K[],
  bucket: Bucket
): DayGroup<K>[] {
  const out = new Map<string, DayGroup<K>>()
  for (const d of days) {
    const key =
      bucket === 'day' ? d.day : bucket === 'week' ? mondayOf(d.day) : `${d.day.slice(0, 7)}-01`
    let row = out.get(key)
    if (!row) {
      row = { key, days: 0, ...Object.fromEntries(keys.map((k) => [k, 0])) } as DayGroup<K>
      out.set(key, row)
    }
    row.days++
    for (const k of keys) (row as Record<string, number>)[k] += Number(d[k]) || 0
  }
  return [...out.values()]
}
