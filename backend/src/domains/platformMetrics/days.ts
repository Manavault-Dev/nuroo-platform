/**
 * Calendar days for the founder's reports. A day is counted in Bishkek time (UTC+6, no
 * daylight saving), so a sign-up at 01:00 local time lands on the day people remember.
 * Days are plain `YYYY-MM-DD` strings and months `YYYY-MM`: they sort and compare as text.
 */

export const DAY_MS = 86_400_000
const TZ_OFFSET_MS = 6 * 3_600_000

/** Wide enough for three years of history in one report. */
export const MAX_RANGE_DAYS = 1100
export const DEFAULT_RANGE_DAYS = 30

export interface DayRange {
  from: string
  to: string
}

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/

const utcDay = (ms: number): string => new Date(ms).toISOString().slice(0, 10)
const dayMs = (day: string): number => Date.parse(`${day}T00:00:00Z`)

/** The Bishkek calendar day of a moment. */
export function dayOf(moment: Date): string {
  return utcDay(moment.getTime() + TZ_OFFSET_MS)
}

/** A real calendar day (2026-02-30 is not). */
export function isDay(value: unknown): value is string {
  return typeof value === 'string' && DAY_RE.test(value) && utcDay(dayMs(value)) === value
}

export function isMonth(value: unknown): value is string {
  return typeof value === 'string' && MONTH_RE.test(value)
}

export function addDays(day: string, n: number): string {
  return utcDay(dayMs(day) + n * DAY_MS)
}

/** Whole days from `a` to `b` (negative when `b` is earlier). */
export function daysBetween(a: string, b: string): number {
  return Math.round((dayMs(b) - dayMs(a)) / DAY_MS)
}

/** The Monday of the week a day belongs to. */
export function weekOf(day: string): string {
  const weekday = (new Date(dayMs(day)).getUTCDay() + 6) % 7 // Monday = 0
  return addDays(day, -weekday)
}

export const monthOfDay = (day: string): string => day.slice(0, 7)

export function addMonths(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number)
  const index = y * 12 + (m - 1) + n
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`
}

/** Months from `a` to `b` inclusive, in order; empty when `b` is before `a`. */
export function monthsFrom(a: string, b: string): string[] {
  const out: string[] = []
  for (let m = a; m <= b && out.length < 600; m = addMonths(m, 1)) out.push(m)
  return out
}

/** Every day of a range, in order. */
export function daysOf(range: DayRange): string[] {
  const out: string[] = []
  for (let d = range.from; d <= range.to; d = addDays(d, 1)) out.push(d)
  return out
}

export const inRange = (day: string, range: DayRange): boolean =>
  day >= range.from && day <= range.to

/** The range of the same length that ends the day before this one starts. */
export function previousRange(range: DayRange): DayRange {
  const length = daysBetween(range.from, range.to) + 1
  return { from: addDays(range.from, -length), to: addDays(range.from, -1) }
}

export type RangeResult = { ok: true; range: DayRange } | { ok: false; error: string }

/** Reads `from`/`to` from a query; both missing means the last 30 days up to today. */
export function parseRange(
  from: string | undefined,
  to: string | undefined,
  today: string
): RangeResult {
  if (!from && !to) {
    return { ok: true, range: { from: addDays(today, -(DEFAULT_RANGE_DAYS - 1)), to: today } }
  }
  if (!isDay(from) || !isDay(to)) {
    return { ok: false, error: 'from and to must both be dates like 2026-01-31' }
  }
  if (to < from) return { ok: false, error: 'to must not be before from' }
  if (daysBetween(from, to) + 1 > MAX_RANGE_DAYS) {
    return { ok: false, error: `a report covers at most ${MAX_RANGE_DAYS} days` }
  }
  return { ok: true, range: { from, to } }
}

/** Percent change, or null when there is nothing to compare with. */
export function growthPct(current: number, previous: number): number | null {
  if (previous <= 0) return null
  return Math.round(((current - previous) / previous) * 100)
}
