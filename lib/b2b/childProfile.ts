/**
 * What a child's profile works out from the records: how the last diagnostic differs from the one
 * before, how a month of attendance adds up and lays out, which charge is the entry fee. Pure.
 */
import type {
  AttendanceStatus,
  ChildAttendance,
  Diagnostic,
  DiagnosticDomain,
  EventKind,
  Invoice,
  JournalType,
} from '@/lib/b2b/api'

export const DIAGNOSTIC_DOMAINS: DiagnosticDomain[] = [
  'speech',
  'understanding',
  'fineMotor',
  'grossMotor',
  'attention',
  'memory',
  'social',
  'selfCare',
]
export const JOURNAL_TYPES: JournalType[] = ['achievement', 'event']
export const EVENT_KINDS: EventKind[] = [
  'illness',
  'injury',
  'groupChange',
  'holiday',
  'parentTalk',
  'other',
]

/**
 * How each scored area changed since the diagnostic of the same field before this one: a positive
 * number is progress. An area not scored both times has no change to show. `items` is newest first.
 */
export function diagnosticChanges(
  items: Diagnostic[],
  current: Diagnostic
): Partial<Record<DiagnosticDomain, number>> {
  const before = items.find(
    (d) =>
      d.id !== current.id &&
      d.area.toLowerCase() === current.area.toLowerCase() &&
      (d.date < current.date ||
        (d.date === current.date && (d.createdAt ?? '') < (current.createdAt ?? '')))
  )
  if (!before) return {}
  const out: Partial<Record<DiagnosticDomain, number>> = {}
  for (const domain of DIAGNOSTIC_DOMAINS) {
    const now = current.scores[domain]
    const was = before.scores[domain]
    if (now !== undefined && was !== undefined) out[domain] = now - was
  }
  return out
}

export interface AttendanceCounts {
  present: number
  absent: number
  late: number
}

export function countStatuses(days: ChildAttendance['days']): AttendanceCounts {
  const counts: AttendanceCounts = { present: 0, absent: 0, late: 0 }
  for (const d of days) counts[d.status]++
  return counts
}

/** Share of marked days the child came (a late arrival counts as coming), as a whole percent. */
export function attendanceRate(counts: AttendanceCounts): number | null {
  const total = counts.present + counts.absent + counts.late
  return total === 0 ? null : Math.round(((counts.present + counts.late) / total) * 100)
}

export function daysOfMonth(days: ChildAttendance['days'], month: string) {
  return days.filter((d) => d.date.startsWith(`${month}-`))
}

export interface CalendarCell {
  date: string
  day: number
  status: AttendanceStatus | 'vacation' | null
}

/** A month as weeks that start on Monday; cells outside the month are null. */
export function monthGrid(
  month: string,
  days: ChildAttendance['days'],
  vacation: ChildAttendance['vacation']
): Array<Array<CalendarCell | null>> {
  const [y, m] = month.split('-').map(Number)
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7
  const byDate = new Map(days.map((d) => [d.date, d.status]))
  const cells: Array<CalendarCell | null> = Array.from({ length: lead }, () => null)
  for (let day = 1; day <= last; day++) {
    const date = `${month}-${String(day).padStart(2, '0')}`
    const marked = byDate.get(date)
    const away =
      !!vacation && vacation.from <= date && (vacation.to === null || date <= vacation.to)
    cells.push({ date, day, status: marked ?? (away ? 'vacation' : null) })
  }
  while (cells.length % 7 !== 0) cells.push(null)
  const weeks: Array<Array<CalendarCell | null>> = []
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7))
  return weeks
}

export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split('-').map(Number)
  const d = new Date(Date.UTC(y, m - 1 + by, 1))
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}

/** The entry fee among a child's charges: the first one marked as such. */
export function entryFeeOf(invoices: Invoice[]): Invoice | null {
  return invoices.find((i) => i.chargeKind === 'entry_fee' && i.status !== 'canceled') ?? null
}

export interface FinanceFigures {
  /** the last day money came in, from any charge */
  lastPaidOn: string | null
  /** what is owed up to today across every charge */
  owed: number
}

export function financeFigures(invoices: Invoice[], today: string): FinanceFigures {
  let lastPaidOn: string | null = null
  let owed = 0
  for (const i of invoices) {
    if (i.status === 'canceled' || i.status === 'expired' || i.status === 'failed') continue
    const paidDay = i.paidAt ? i.paidAt.slice(0, 10) : null
    if (paidDay && (!lastPaidOn || paidDay > lastPaidOn)) lastPaidOn = paidDay
    if (i.status !== 'paid' && i.dueDate <= today)
      owed += Math.max(0, i.amount - (i.paidAmount ?? 0))
  }
  return { lastPaidOn, owed }
}
