/**
 * The periods offered for the money report. Days are plain "YYYY-MM-DD" in the person's own
 * calendar: "this month" is the month on their wall calendar, whatever the server's clock says.
 */
export type PeriodPreset = 'thisMonth' | 'lastMonth' | 'thisQuarter' | 'thisYear'

export interface DayRange {
  from: string
  to: string
}

const pad = (n: number) => String(n).padStart(2, '0')
const day = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`
const lastDayOf = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate()

export function presetRange(preset: PeriodPreset, today: Date = new Date()): DayRange {
  const y = today.getFullYear()
  const m = today.getMonth() + 1
  switch (preset) {
    case 'thisMonth':
      return { from: day(y, m, 1), to: day(y, m, lastDayOf(y, m)) }
    case 'lastMonth': {
      const py = m === 1 ? y - 1 : y
      const pm = m === 1 ? 12 : m - 1
      return { from: day(py, pm, 1), to: day(py, pm, lastDayOf(py, pm)) }
    }
    case 'thisQuarter': {
      const first = Math.floor((m - 1) / 3) * 3 + 1
      return { from: day(y, first, 1), to: day(y, first + 2, lastDayOf(y, first + 2)) }
    }
    case 'thisYear':
      return { from: day(y, 1, 1), to: day(y, 12, 31) }
  }
}

/** A custom period the server will accept: both days real, in order, at most a year. */
export function isValidRange(range: DayRange): boolean {
  const ok = (v: string) =>
    /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`))
  if (!ok(range.from) || !ok(range.to) || range.from > range.to) return false
  const days =
    (Date.parse(`${range.to}T00:00:00Z`) - Date.parse(`${range.from}T00:00:00Z`)) / 86_400_000 + 1
  return days <= 366
}
