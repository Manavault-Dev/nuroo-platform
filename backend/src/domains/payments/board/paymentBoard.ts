/**
 * The board a director looks at: for one month, each child with what they should pay, what
 * they paid, what is left, and where they stand. Pure (no database).
 *
 * "What is left" counts every month up to the one on screen, so a debt from October still
 * shows in December. Money for months after the one on screen is not a debt yet.
 */
import type { InvoiceDoc } from '../invoice.service.js'
import { MANUALLY_PAYABLE_SOURCES, paidAmountOf } from '../invoicePayments.js'
import { touchesMonth, type Vacation } from './vacation.js'

export interface BoardChild {
  id: string
  name: string
  parentId: string | null
  branchId: string | null
  plan: { amount: number; dueDay: number; from?: string } | null
  /** time away, when the child has some */
  vacation?: Vacation | null
  /** in the archive, shown only while it still owes */
  archived?: { leftOn: string | null } | null
}

export type BoardState = 'paid' | 'partial' | 'overdue' | 'pending' | 'none'

export interface BoardInvoice {
  id: string
  month: string
  amount: number
  paid: number
  remaining: number
  dueDate: string
  /** made by the plan (it cannot be deleted; set the month to 0 instead) */
  fromPlan: boolean
}

export interface BoardRow {
  childId: string
  name: string
  parentId: string | null
  branchId: string | null
  plan: { amount: number; dueDay: number; from?: string } | null
  /** this month: what is asked, what is paid of it, what is left of it */
  month: { charged: number; paid: number; remaining: number; invoiceId: string | null }
  /** everything still owed up to this month, and how much of it is late */
  debt: { total: number; overdue: number }
  state: BoardState
  /** what is owed, oldest first: where the next payment goes */
  owing: BoardInvoice[]
  /** time away that touches this month, so the screen can say why nothing is asked */
  vacation: Vacation | null
  /** the child is in the archive: the row is here for what it still owes */
  archived: { leftOn: string | null } | null
}

export interface BoardTotals {
  /** what the month asks of everyone */
  expected: number
  /** what has been paid of it */
  received: number
  /** all that is still owed, earlier months included */
  debt: number
  overdue: number
  counts: Record<BoardState, number>
}

const NOT_OWED = new Set(['canceled', 'expired', 'failed'])
const round2 = (n: number) => Math.round(n * 100) / 100

/** The month an invoice is for: its billing period, or the month it falls due. */
export const monthOfInvoice = (invoice: Pick<InvoiceDoc, 'periodStart' | 'dueDate'>): string =>
  (invoice.periodStart || invoice.dueDate || '').slice(0, 7)

const ORDER: Record<BoardState, number> = { overdue: 0, partial: 1, pending: 2, paid: 3, none: 4 }

export function buildBoard(input: {
  children: BoardChild[]
  invoices: InvoiceDoc[]
  month: string
  today: string
}): { rows: BoardRow[]; totals: BoardTotals } {
  const { children, invoices, month, today } = input

  const byChild = new Map<string, InvoiceDoc[]>()
  for (const invoice of invoices) {
    if (
      !invoice.childId ||
      NOT_OWED.has(invoice.status) ||
      !(MANUALLY_PAYABLE_SOURCES as readonly string[]).includes(invoice.sourceType)
    ) {
      continue
    }
    const list = byChild.get(invoice.childId) ?? []
    list.push(invoice)
    byChild.set(invoice.childId, list)
  }

  const totals: BoardTotals = {
    expected: 0,
    received: 0,
    debt: 0,
    overdue: 0,
    counts: { paid: 0, partial: 0, overdue: 0, pending: 0, none: 0 },
  }

  const rows: BoardRow[] = children.map((child) => {
    const mine = byChild.get(child.id) ?? []
    const view = (i: InvoiceDoc): BoardInvoice => {
      const paid = Math.min(paidAmountOf(i), i.amount)
      return {
        id: i.id,
        month: monthOfInvoice(i),
        amount: i.amount,
        paid: round2(paid),
        remaining: round2(Math.max(0, i.amount - paid)),
        dueDate: i.dueDate,
        fromPlan: i.id.startsWith('fee_'),
      }
    }

    const thisMonth = mine.filter((i) => monthOfInvoice(i) === month).map(view)
    const owing = mine
      .filter((i) => monthOfInvoice(i) <= month)
      .map(view)
      .filter((i) => i.remaining > 0)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.id.localeCompare(b.id))

    const charged = round2(thisMonth.reduce((s, i) => s + i.amount, 0))
    const paid = round2(thisMonth.reduce((s, i) => s + i.paid, 0))
    const total = round2(owing.reduce((s, i) => s + i.remaining, 0))
    const late = round2(owing.filter((i) => i.dueDate < today).reduce((s, i) => s + i.remaining, 0))

    let state: BoardState
    if (total > 0) state = late > 0 ? 'overdue' : paid > 0 ? 'partial' : 'pending'
    else state = charged > 0 ? 'paid' : 'none'

    totals.expected = round2(totals.expected + charged)
    totals.received = round2(totals.received + paid)
    totals.debt = round2(totals.debt + total)
    totals.overdue = round2(totals.overdue + late)
    totals.counts[state] += 1

    return {
      childId: child.id,
      name: child.name,
      parentId: child.parentId,
      branchId: child.branchId,
      plan: child.plan,
      month: {
        charged,
        paid,
        remaining: round2(charged - paid),
        // the month's plan charge is the one that can be changed: it comes first
        invoiceId: (thisMonth.find((i) => i.fromPlan) ?? thisMonth[0])?.id ?? null,
      },
      debt: { total, overdue: late },
      state,
      owing,
      vacation: touchesMonth(child.vacation, month) ? (child.vacation ?? null) : null,
      archived: child.archived ?? null,
    }
  })

  rows.sort((a, b) => ORDER[a.state] - ORDER[b.state] || a.name.localeCompare(b.name, 'ru'))
  return { rows, totals }
}
