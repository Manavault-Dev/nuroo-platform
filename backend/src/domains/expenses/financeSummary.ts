/**
 * What came in, what went out, and what was left — for a period, by month and by category,
 * and against the period before it. The cash-flow statement (ДДС) and the profit-and-loss
 * statement (ПиУ) are two views of the same numbers.
 *
 * Pure (no database), so the rules are tested on their own. Money is counted when it moves
 * (the cash basis): income is every payment by the day it came in — cash, transfer, card or
 * Finik — less refunds by the day they were given back; an expense by the day it was paid.
 */
import type { IncomeEvent, RefundEvent } from '../payments/incomeLedger.js'
import { PAYMENT_METHODS, type PaymentMethod } from '../payments/invoicePayments.js'
import type { CategoryDoc, CategoryKind, ExpenseDoc } from './expenseModel.js'
import { addDays, daysBetween } from './recurrence.js'

const round2 = (n: number) => Math.round(n * 100) / 100
const round1 = (n: number) => Math.round(n * 10) / 10

export interface IncomeTotals {
  received: number
  /** what was received, by how it was paid */
  byMethod: Record<PaymentMethod, number>
  refunded: number
  /** received less refunded: what the organization kept */
  net: number
}

export interface ExpenseTotals {
  total: number
  operating: number
  capital: number
  count: number
}

export interface PeriodTotals {
  from: string
  to: string
  income: IncomeTotals
  expenses: ExpenseTotals
  /** ПиУ: income kept, less running costs. Capital spending is shown apart, not taken off here. */
  operatingProfit: number
  /** ДДС: all money in, less all money out, capital spending included. */
  netCashFlow: number
}

export interface MonthRow {
  /** YYYY-MM */
  month: string
  income: number
  operating: number
  capital: number
  operatingProfit: number
  netCashFlow: number
}

export interface CategoryRow {
  categoryId: string
  name: string
  color: string
  kind: CategoryKind
  amount: number
  /** percent of all expenses of the period, one decimal */
  share: number
  count: number
}

export interface Change {
  amount: number
  /** null when the earlier period had nothing to compare with */
  percent: number | null
}

export interface FinanceSummary {
  current: PeriodTotals
  previous: PeriodTotals
  change: {
    income: Change
    expenses: Change
    operatingProfit: Change
    netCashFlow: Change
  }
  byMonth: MonthRow[]
  byCategory: CategoryRow[]
}

export interface SummaryInputs {
  /** money received: it may cover more than the period, each period picks its own days */
  received: IncomeEvent[]
  refunds: RefundEvent[]
  expenses: ExpenseDoc[]
  categories: CategoryDoc[]
}

/** Every month a period touches, in order: a chart has a bar for a month with no money in it too. */
export function monthsBetween(from: string, to: string): string[] {
  const out: string[] = []
  let [y, m] = from.split('-').map(Number)
  const [ty, tm] = to.split('-').map(Number)
  while (y < ty || (y === ty && m <= tm)) {
    out.push(`${y}-${String(m).padStart(2, '0')}`)
    if (m === 12) {
      y += 1
      m = 1
    } else {
      m += 1
    }
  }
  return out
}

/** The stretch of the same length that ends the day before this one starts. */
export function previousPeriod(from: string, to: string): { from: string; to: string } {
  const length = daysBetween(from, to) + 1
  const prevTo = addDays(from, -1)
  return { from: addDays(prevTo, -(length - 1)), to: prevTo }
}

interface Money {
  received: Map<string, number>
  refunded: Map<string, number>
  byMethod: Record<PaymentMethod, number>
}

/** Income of a period, by month: payments by the day received, refunds by the day given back. */
function incomeByMonth(
  received: IncomeEvent[],
  refunds: RefundEvent[],
  from: string,
  to: string
): Money {
  const money: Money = {
    received: new Map(),
    refunded: new Map(),
    byMethod: Object.fromEntries(PAYMENT_METHODS.map((m) => [m, 0])) as Record<
      PaymentMethod,
      number
    >,
  }
  const bump = (map: Map<string, number>, key: string, by: number) =>
    map.set(key, round2((map.get(key) ?? 0) + by))

  for (const e of received) {
    if (e.date < from || e.date > to) continue
    bump(money.received, e.date.slice(0, 7), e.amount)
    money.byMethod[e.method] = round2(money.byMethod[e.method] + e.amount)
  }
  for (const r of refunds) {
    if (r.date >= from && r.date <= to) bump(money.refunded, r.date.slice(0, 7), r.amount)
  }
  return money
}

const sum = (values: Iterable<number>) => round2([...values].reduce((a, b) => a + b, 0))

/** The totals of one period; the months and categories are built on the way. */
export function summarizePeriod(
  inputs: SummaryInputs,
  from: string,
  to: string
): { totals: PeriodTotals; byMonth: MonthRow[]; byCategory: CategoryRow[] } {
  const kindOf = new Map(inputs.categories.map((c) => [c.id, c]))
  const money = incomeByMonth(inputs.received, inputs.refunds, from, to)

  const operating = new Map<string, number>()
  const capital = new Map<string, number>()
  const byCategory = new Map<string, { amount: number; count: number }>()
  let count = 0
  for (const expense of inputs.expenses) {
    if (expense.date < from || expense.date > to) continue
    const category = kindOf.get(expense.categoryId)
    const target = category?.kind === 'capital' ? capital : operating
    const month = expense.date.slice(0, 7)
    target.set(month, round2((target.get(month) ?? 0) + expense.amount))
    const row = byCategory.get(expense.categoryId) ?? { amount: 0, count: 0 }
    row.amount = round2(row.amount + expense.amount)
    row.count += 1
    byCategory.set(expense.categoryId, row)
    count += 1
  }

  const received = sum(money.received.values())
  const refunded = sum(money.refunded.values())
  const income: IncomeTotals = {
    received,
    byMethod: money.byMethod,
    refunded,
    net: round2(received - refunded),
  }
  const operatingTotal = sum(operating.values())
  const capitalTotal = sum(capital.values())
  const expenses: ExpenseTotals = {
    total: round2(operatingTotal + capitalTotal),
    operating: operatingTotal,
    capital: capitalTotal,
    count,
  }

  const months: MonthRow[] = monthsBetween(from, to).map((month) => {
    const net = round2((money.received.get(month) ?? 0) - (money.refunded.get(month) ?? 0))
    const op = operating.get(month) ?? 0
    const cap = capital.get(month) ?? 0
    return {
      month,
      income: net,
      operating: op,
      capital: cap,
      operatingProfit: round2(net - op),
      netCashFlow: round2(net - op - cap),
    }
  })

  const categories: CategoryRow[] = [...byCategory.entries()]
    .map(([categoryId, { amount, count: n }]) => {
      const category = kindOf.get(categoryId)
      return {
        categoryId,
        name: category?.name ?? '—',
        color: category?.color ?? '#94A3B8',
        kind: category?.kind ?? ('operating' as CategoryKind),
        amount,
        share: expenses.total > 0 ? round1((amount / expenses.total) * 100) : 0,
        count: n,
      }
    })
    .sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name, 'ru'))

  return {
    totals: {
      from,
      to,
      income,
      expenses,
      operatingProfit: round2(income.net - expenses.operating),
      netCashFlow: round2(income.net - expenses.total),
    },
    byMonth: months,
    byCategory: categories,
  }
}

function change(current: number, previous: number): Change {
  return {
    amount: round2(current - previous),
    percent: previous === 0 ? null : round1(((current - previous) / Math.abs(previous)) * 100),
  }
}

/**
 * The full picture: the period asked for, the one just before it, and how the numbers moved.
 * `inputs` must hold what both periods need (the callers load both).
 */
export function buildFinanceSummary(
  inputs: SummaryInputs,
  from: string,
  to: string
): FinanceSummary {
  const now = summarizePeriod(inputs, from, to)
  const before = previousPeriod(from, to)
  const prev = summarizePeriod(inputs, before.from, before.to)
  return {
    current: now.totals,
    previous: prev.totals,
    change: {
      income: change(now.totals.income.net, prev.totals.income.net),
      expenses: change(now.totals.expenses.total, prev.totals.expenses.total),
      operatingProfit: change(now.totals.operatingProfit, prev.totals.operatingProfit),
      netCashFlow: change(now.totals.netCashFlow, prev.totals.netCashFlow),
    },
    byMonth: now.byMonth,
    byCategory: now.byCategory,
  }
}
