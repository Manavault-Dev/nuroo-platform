/**
 * The small rules of the payments board and of the "Оплата" column in the list of children:
 * moving between months, which filter a state belongs to, and the counts on the filter chips.
 * Kept apart from the screens so they can be tested.
 */
import type { BoardRow, BoardState } from '@/lib/b2b/api'

export type BoardFilter = 'all' | 'owe' | 'paid' | 'none'

/** "Owes" is everything not settled: late, partly paid, and still waiting. */
export function matchesBoardFilter(state: BoardState, filter: BoardFilter): boolean {
  switch (filter) {
    case 'all':
      return true
    case 'owe':
      return state === 'overdue' || state === 'partial' || state === 'pending'
    case 'paid':
      return state === 'paid'
    case 'none':
      return state === 'none'
  }
}

export interface BoardCounts {
  all: number
  owe: number
  paid: number
  none: number
}

export function countBoard(rows: ReadonlyArray<Pick<BoardRow, 'state'>>): BoardCounts {
  const counts: BoardCounts = { all: rows.length, owe: 0, paid: 0, none: 0 }
  for (const row of rows) {
    if (row.state === 'paid') counts.paid += 1
    else if (row.state === 'none') counts.none += 1
    else counts.owe += 1
  }
  return counts
}

/** The month before or after a "YYYY-MM", across a year end. */
export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split('-').map(Number)
  const index = y * 12 + (m - 1) + by
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`
}

/** The current month of the board's own clock ("YYYY-MM"), from the day the server gave. */
export const monthOfDay = (day: string): string => day.slice(0, 7)

/** "декабрь 2026 г.": the month in the reader's language. */
export function monthName(month: string, locale: string): string {
  const [y, m] = month.split('-').map(Number)
  const date = new Date(y, (m || 1) - 1, 1)
  if (Number.isNaN(date.getTime())) return month
  return date.toLocaleDateString(locale, { month: 'long', year: 'numeric' })
}

/** The total still owed by the children in the list. Rows not in the list are not counted. */
export function owedBy(rows: ReadonlyArray<Pick<BoardRow, 'debt' | 'state'>>): number {
  const sum = rows.reduce(
    (s, r) => s + (r.state === 'paid' || r.state === 'none' ? 0 : r.debt.total),
    0
  )
  return Math.round(sum * 100) / 100
}
