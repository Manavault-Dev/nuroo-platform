/**
 * The calendar of a payment that comes every month (rent, internet, salaries), and which of
 * three states it is in. Pure (no database), so the awkward cases are tested on their own:
 * a payment on the 31st in a month that has 30 days, and a year that turns.
 *
 * Days are "YYYY-MM-DD" in the organization's own time.
 */

const pad = (n: number) => String(n).padStart(2, '0')

export const daysInMonth = (year: number, month: number): number =>
  new Date(Date.UTC(year, month, 0)).getUTCDate()

const parts = (day: string): [number, number, number] => {
  const [y, m, d] = day.split('-').map(Number)
  return [y, m, d]
}

/** The payment day of a month. A 31st falls on the last day of a shorter month, and comes back after. */
export function dueInMonth(year: number, month: number, dayOfMonth: number): string {
  return `${year}-${pad(month)}-${pad(Math.min(dayOfMonth, daysInMonth(year, month)))}`
}

/** The payment after the one due on `due`: next month, on the same day of the month. */
export function nextDueAfter(due: string, dayOfMonth: number): string {
  const [y, m] = parts(due)
  return m === 12 ? dueInMonth(y + 1, 1, dayOfMonth) : dueInMonth(y, m + 1, dayOfMonth)
}

export function addDays(day: string, days: number): string {
  const [y, m, d] = parts(day)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

/** Whole days from `from` to `to`: positive when `to` is later. */
export function daysBetween(from: string, to: string): number {
  const [fy, fm, fd] = parts(from)
  const [ty, tm, td] = parts(to)
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86_400_000)
}

/**
 * paid     — the last payment was made and the next one has not yet come within its reminder;
 * overdue  — the payment's day has passed without it being paid;
 * planned  — everything else: it is coming, and is shown as a reminder once it is close.
 */
export type RecurringStatus = 'planned' | 'paid' | 'overdue'

export function recurringStatus(input: {
  nextDue: string
  /** The due day of the cycle that was last paid, or null when none was. */
  lastPaidFor: string | null
  remindDaysBefore: number
  today: string
}): RecurringStatus {
  const { nextDue, lastPaidFor, remindDaysBefore, today } = input
  if (nextDue < today) return 'overdue'
  if (lastPaidFor && today < addDays(nextDue, -remindDaysBefore)) return 'paid'
  return 'planned'
}
