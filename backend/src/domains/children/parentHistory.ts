/**
 * What a parent keeps of a centre their child left: the history of that time, to read.
 * Nothing new reaches them from the centre (news, tasks), and they change nothing.
 *
 * The child's record at the centre says who the parent was (childArchive.ts): that, and not
 * anything the parent's app could write, decides who may read the history.
 *
 * Pure rules here; parentHistory.service.ts reads.
 */
import { isStaffArchived, parentToRestore } from './childArchive.js'

/** The parent the child had when the centre put it in the archive, or null. */
export function formerParentOf(data: Record<string, unknown> | undefined): string | null {
  return data && isStaffArchived(data) ? parentToRestore(data) : null
}

const dayOf = (value: unknown): string | null => {
  const d =
    (value as { toDate?: () => Date } | null)?.toDate?.() ??
    (typeof value === 'string' ? new Date(value) : null)
  return d && !Number.isNaN(d.getTime()) ? d.toISOString().slice(0, 10) : null
}

/** The first day the child was at the centre, as far as the record knows. */
export const joinedOnOf = (data: Record<string, unknown>): string | null =>
  dayOf(data.assignedAt) ?? dayOf(data.createdAt)

export type AttendanceStatus = 'present' | 'absent' | 'late'

export interface AttendanceMonth {
  month: string
  present: number
  late: number
  absent: number
}

/** The marked days up to the last one, added up by month, the latest month first. */
export function attendanceByMonth(
  days: Array<{ date: string; status: string }>,
  leftOn: string | null
): { total: Omit<AttendanceMonth, 'month'>; months: AttendanceMonth[] } {
  const months = new Map<string, AttendanceMonth>()
  const total = { present: 0, late: 0, absent: 0 }
  for (const { date, status } of days) {
    if (!['present', 'absent', 'late'].includes(status)) continue
    if (leftOn && date > leftOn) continue
    const month = date.slice(0, 7)
    const row = months.get(month) ?? { month, present: 0, late: 0, absent: 0 }
    row[status as AttendanceStatus] += 1
    total[status as AttendanceStatus] += 1
    months.set(month, row)
  }
  return {
    total,
    months: [...months.values()].sort((a, b) => b.month.localeCompare(a.month)),
  }
}

export interface HistoryCharge {
  id: string
  description: string
  /** the month it is for, when it is a monthly charge */
  periodStart: string | null
  dueDate: string
  amount: number
  paid: number
  status: string
  currency: string
}

const round2 = (n: number) => Math.round(n * 100) / 100
const OWED = new Set(['pending', 'upcoming', 'overdue'])

/** What was asked and paid at the centre, the latest first, with what was paid and is owed. */
export function paymentSummary(charges: HistoryCharge[]): {
  charges: HistoryCharge[]
  paid: number
  owed: number
  currency: string
} {
  const kept = charges
    .filter((c) => c.status !== 'canceled')
    .sort((a, b) => (b.periodStart ?? b.dueDate).localeCompare(a.periodStart ?? a.dueDate))
  return {
    charges: kept,
    paid: round2(kept.reduce((sum, c) => sum + c.paid, 0)),
    owed: round2(
      kept.filter((c) => OWED.has(c.status)).reduce((sum, c) => sum + (c.amount - c.paid), 0)
    ),
    currency: kept[0]?.currency ?? 'KGS',
  }
}
