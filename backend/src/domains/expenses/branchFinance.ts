/**
 * The money of each branch for a month — what it took in, what it spent, what is left, and what
 * is still owed to it — for the branches page. It reads the same sources as the finance report
 * ("Итоги"), so the two never disagree: income from payments of every kind, expenses by branch,
 * what is owed from what is left on unpaid invoices.
 *
 * `summarizeBranchMoney` is pure; `loadBranchFinance` fetches what it needs.
 */
import type { Firestore } from 'firebase-admin/firestore'
import { docToInvoice, type InvoiceDoc } from '../payments/invoice.service.js'
import { loadInvoicesForPeriod } from '../payments/invoiceReport.routes.js'
import {
  incomeEvents,
  loadLedgerPayments,
  type IncomeEvent,
  type RefundEvent,
} from '../payments/incomeLedger.js'
import { paidAmountOf } from '../payments/invoicePayments.js'
import { monthRange } from '../payments/board/feePlan.js'
import { docToExpense, type CategoryDoc, type ExpenseDoc } from './expenseModel.js'
import { EXPENSES, loadCategories } from './expenseStore.js'

const round2 = (n: number) => Math.round(n * 100) / 100

export interface BranchMoney {
  /** received less refunded */
  revenue: number
  /** everything spent, capital included */
  expenses: number
  /** revenue less running costs; capital spending is not taken off */
  operatingProfit: number
  unpaidCount: number
  unpaidAmount: number
}

const empty = (): BranchMoney => ({
  revenue: 0,
  expenses: 0,
  operatingProfit: 0,
  unpaidCount: 0,
  unpaidAmount: 0,
})

export interface BranchFinance {
  month: string
  byBranch: Map<string, BranchMoney>
  /** the whole organization, branches and money that belongs to none */
  total: BranchMoney
  /** money that belongs to no branch: shown apart so the branches add up honestly */
  unassigned: BranchMoney
}

export function summarizeBranchMoney(input: {
  received: IncomeEvent[]
  refunds: RefundEvent[]
  expenses: ExpenseDoc[]
  categories: CategoryDoc[]
  owing: InvoiceDoc[]
  branchIds: string[]
  month: string
}): BranchFinance {
  const capital = new Set(input.categories.filter((c) => c.kind === 'capital').map((c) => c.id))
  const byBranch = new Map<string, BranchMoney>(input.branchIds.map((id) => [id, empty()]))
  const total = empty()
  const unassigned = empty()
  const operating = new Map<string, number>()
  let operatingTotal = 0
  let operatingUnassigned = 0

  /** The row for money of this branch: a branch that no longer exists counts as none. */
  const rowFor = (branchId: string | null | undefined): BranchMoney =>
    (branchId && byBranch.get(branchId)) || unassigned
  const bump = (m: BranchMoney, key: 'revenue' | 'expenses' | 'unpaidAmount', by: number) => {
    m[key] = round2(m[key] + by)
  }

  for (const e of input.received) {
    bump(rowFor(e.branchId), 'revenue', e.amount)
    bump(total, 'revenue', e.amount)
  }
  for (const r of input.refunds) {
    bump(rowFor(r.branchId), 'revenue', -r.amount)
    bump(total, 'revenue', -r.amount)
  }
  for (const x of input.expenses) {
    if (x.date.slice(0, 7) !== input.month) continue
    const row = rowFor(x.branchId)
    bump(row, 'expenses', x.amount)
    bump(total, 'expenses', x.amount)
    if (!capital.has(x.categoryId)) {
      const id = x.branchId && byBranch.has(x.branchId) ? x.branchId : null
      if (id) operating.set(id, round2((operating.get(id) ?? 0) + x.amount))
      else operatingUnassigned = round2(operatingUnassigned + x.amount)
      operatingTotal = round2(operatingTotal + x.amount)
    }
  }
  for (const i of input.owing) {
    const left = Math.max(0, i.amount - Math.min(paidAmountOf(i), i.amount))
    if (left <= 0) continue
    const row = rowFor(i.branchId)
    row.unpaidCount += 1
    total.unpaidCount += 1
    bump(row, 'unpaidAmount', left)
    bump(total, 'unpaidAmount', left)
  }

  for (const [id, m] of byBranch) m.operatingProfit = round2(m.revenue - (operating.get(id) ?? 0))
  unassigned.operatingProfit = round2(unassigned.revenue - operatingUnassigned)
  total.operatingProfit = round2(total.revenue - operatingTotal)

  return { month: input.month, byBranch, total, unassigned }
}

export async function loadBranchFinance(
  db: Firestore,
  orgId: string,
  month: string,
  branchIds: string[]
): Promise<BranchFinance> {
  const { first, last } = monthRange(month)
  const [period, ledger, expenseSnap, owingSnap, categories] = await Promise.all([
    loadInvoicesForPeriod(db, orgId, first, last),
    loadLedgerPayments(db, orgId, first, last),
    db
      .collection(EXPENSES(orgId))
      .where('date', '>=', first)
      .where('date', '<=', last)
      .limit(5000)
      .get(),
    db
      .collection(`organizations/${orgId}/invoices`)
      .where('status', 'in', ['pending', 'overdue', 'upcoming'])
      .limit(5000)
      .get(),
    loadCategories(db, orgId),
  ])
  const income = incomeEvents({
    invoices: period.invoices,
    payments: ledger.payments,
    from: first,
    to: last,
  })
  return summarizeBranchMoney({
    received: income.received,
    refunds: income.refunds,
    expenses: expenseSnap.docs.map((d) => docToExpense(d.id, d.data())),
    categories,
    owing: owingSnap.docs.map((d) => docToInvoice(d)),
    branchIds,
    month,
  })
}
