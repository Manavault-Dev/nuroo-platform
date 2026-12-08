import { describe, it, expect } from 'vitest'
import type { InvoiceDoc } from '../../payments/invoice.service.js'
import type { CategoryDoc, ExpenseDoc } from '../expenseModel.js'
import { incomeEvents } from '../../payments/incomeLedger.js'
import type { LedgerPayment } from '../../payments/invoicePayments.js'
import {
  buildFinanceSummary,
  monthsBetween,
  previousPeriod,
  summarizePeriod,
  type SummaryInputs,
} from '../financeSummary.js'

let n = 0
const invoice = (over: Partial<InvoiceDoc> = {}): InvoiceDoc =>
  ({
    id: `i${++n}`,
    amount: 1000,
    status: 'paid',
    dueDate: '2026-11-10',
    refunds: [],
    ...over,
  }) as InvoiceDoc

const expense = (over: Partial<ExpenseDoc> = {}): ExpenseDoc => ({
  id: `e${++n}`,
  amount: 100,
  currency: 'KGS',
  date: '2026-11-10',
  categoryId: 'rent',
  branchId: null,
  paymentMethod: 'cash',
  counterparty: null,
  comment: null,
  receipt: null,
  recurringId: null,
  createdBy: 'a',
  createdAt: null,
  updatedAt: null,
  ...over,
})

const category = (id: string, kind: 'operating' | 'capital' = 'operating'): CategoryDoc => ({
  id,
  name: id.toUpperCase(),
  color: '#112233',
  kind,
  archived: false,
  system: false,
  sortOrder: 0,
})

const CATEGORIES = [category('rent'), category('food'), category('capex', 'capital')]
/** What the tests describe — invoices, ledger payments, expenses — turned into what the summary reads. */
const inputs = (
  over: {
    invoices?: InvoiceDoc[]
    payments?: LedgerPayment[]
    expenses?: ExpenseDoc[]
    categories?: CategoryDoc[]
  } = {}
): SummaryInputs => {
  const { received, refunds } = incomeEvents({
    invoices: over.invoices ?? [],
    payments: over.payments ?? [],
    from: '2000-01-01',
    to: '2099-12-31',
  })
  return {
    received,
    refunds,
    expenses: over.expenses ?? [],
    categories: over.categories ?? CATEGORIES,
  }
}
const ledgerPay = (over: Partial<LedgerPayment> = {}): LedgerPayment => ({
  id: `p${++n}`,
  invoiceId: 'i1',
  childId: 'c1',
  parentId: '',
  amount: 1000,
  currency: 'KGS',
  method: 'cash',
  date: '2026-11-10',
  branchId: null,
  note: null,
  recordedBy: 'admin1',
  source: 'manual',
  transactionId: null,
  voided: false,
  voidedBy: null,
  voidReason: null,
  createdAt: null,
  ...over,
})
// midday in Bishkek is 06:00 UTC
const paid = (day: string, amount = 1000) =>
  invoice({ amount, paidAt: new Date(`${day}T06:00:00Z`), status: 'paid' })

describe('the calendar of a report', () => {
  it('lists every month a period touches, across a year end', () => {
    expect(monthsBetween('2026-11-15', '2027-02-03')).toEqual([
      '2026-11',
      '2026-12',
      '2027-01',
      '2027-02',
    ])
    expect(monthsBetween('2026-11-01', '2026-11-30')).toEqual(['2026-11'])
  })

  it('compares with the stretch of the same length just before', () => {
    expect(previousPeriod('2026-11-01', '2026-11-30')).toEqual({
      from: '2026-10-02',
      to: '2026-10-31',
    })
    expect(previousPeriod('2026-11-10', '2026-11-10')).toEqual({
      from: '2026-11-09',
      to: '2026-11-09',
    })
    expect(previousPeriod('2026-01-01', '2026-12-31')).toEqual({
      from: '2025-01-01',
      to: '2025-12-31',
    })
  })
})

describe('money in', () => {
  it('counts invoices by the day they were paid, not the day they fell due', () => {
    const { totals } = summarizePeriod(
      inputs({
        invoices: [
          invoice({ dueDate: '2026-10-25', paidAt: new Date('2026-11-03T06:00:00Z'), amount: 700 }),
          invoice({ dueDate: '2026-11-20', paidAt: new Date('2026-12-02T06:00:00Z'), amount: 900 }),
        ],
      }),
      '2026-11-01',
      '2026-11-30'
    )
    expect(totals.income.received).toBe(700)
  })

  it('leaves out invoices nobody paid', () => {
    const { totals } = summarizePeriod(
      inputs({
        invoices: [
          invoice({ status: 'pending', paidAt: undefined }),
          invoice({ status: 'overdue', paidAt: undefined }),
          invoice({ status: 'canceled', paidAt: undefined }),
          paid('2026-11-05', 400),
        ],
      }),
      '2026-11-01',
      '2026-11-30'
    )
    expect(totals.income.received).toBe(400)
  })

  it('takes refunds off in the month they were given back, even for an earlier payment', () => {
    const refunded = invoice({
      amount: 1000,
      paidAt: new Date('2026-10-20T06:00:00Z'),
      refunds: [{ id: 'r', amount: 300, reason: 'x', at: new Date('2026-11-04T06:00:00Z') }],
    } as Partial<InvoiceDoc>)

    const nov = summarizePeriod(inputs({ invoices: [refunded] }), '2026-11-01', '2026-11-30')
    expect(nov.totals.income).toMatchObject({ received: 0, refunded: 300, net: -300 })

    const oct = summarizePeriod(inputs({ invoices: [refunded] }), '2026-10-01', '2026-10-31')
    expect(oct.totals.income).toMatchObject({ received: 1000, refunded: 0, net: 1000 })
  })

  it("reads the day in the organization's own time: 02:00 on 1 December in Bishkek is not November", () => {
    const lateNight = invoice({ amount: 500, paidAt: new Date('2026-11-30T20:00:00Z') })
    const nov = summarizePeriod(inputs({ invoices: [lateNight] }), '2026-11-01', '2026-11-30')
    const dec = summarizePeriod(inputs({ invoices: [lateNight] }), '2026-12-01', '2026-12-31')
    expect(nov.totals.income.received).toBe(0)
    expect(dec.totals.income.received).toBe(500)
  })
})

describe('money out', () => {
  it('counts the expenses of the period, ends included, and nothing outside it', () => {
    const { totals } = summarizePeriod(
      inputs({
        expenses: [
          expense({ date: '2026-11-01', amount: 100 }),
          expense({ date: '2026-11-30', amount: 200 }),
          expense({ date: '2026-10-31', amount: 999 }),
          expense({ date: '2026-12-01', amount: 999 }),
        ],
      }),
      '2026-11-01',
      '2026-11-30'
    )
    expect(totals.expenses).toEqual({ total: 300, operating: 300, capital: 0, count: 2 })
  })

  it('keeps capital spending apart from running costs', () => {
    const { totals } = summarizePeriod(
      inputs({
        expenses: [
          expense({ categoryId: 'rent', amount: 400 }),
          expense({ categoryId: 'capex', amount: 5000 }),
        ],
      }),
      '2026-11-01',
      '2026-11-30'
    )
    expect(totals.expenses).toEqual({ total: 5400, operating: 400, capital: 5000, count: 2 })
  })

  it('adds money without float drift', () => {
    const { totals } = summarizePeriod(
      inputs({ expenses: [expense({ amount: 0.1 }), expense({ amount: 0.2 })] }),
      '2026-11-01',
      '2026-11-30'
    )
    expect(totals.expenses.total).toBe(0.3)
  })
})

describe('the two statements', () => {
  const data = inputs({
    invoices: [paid('2026-11-05', 10000)],
    expenses: [
      expense({ categoryId: 'rent', amount: 3000 }),
      expense({ categoryId: 'food', amount: 1000 }),
      expense({ categoryId: 'capex', amount: 4000 }),
    ],
  })

  it('profit and loss: income less running costs, capital shown apart', () => {
    const { totals } = summarizePeriod(data, '2026-11-01', '2026-11-30')
    expect(totals.operatingProfit).toBe(6000)
  })

  it('cash flow: all money in less all money out, capital included', () => {
    const { totals } = summarizePeriod(data, '2026-11-01', '2026-11-30')
    expect(totals.netCashFlow).toBe(2000)
  })

  it('shows a loss as a negative number', () => {
    const { totals } = summarizePeriod(
      inputs({ invoices: [paid('2026-11-05', 1000)], expenses: [expense({ amount: 4000 })] }),
      '2026-11-01',
      '2026-11-30'
    )
    expect(totals.operatingProfit).toBe(-3000)
  })
})

describe('by month', () => {
  it('has a row for every month, empty ones too, and the rows add up to the totals', () => {
    const { totals, byMonth } = summarizePeriod(
      inputs({
        invoices: [paid('2026-10-05', 1000), paid('2026-12-20', 3000)],
        expenses: [
          expense({ date: '2026-10-10', amount: 200 }),
          expense({ date: '2026-12-02', amount: 500, categoryId: 'capex' }),
        ],
      }),
      '2026-10-01',
      '2026-12-31'
    )

    expect(byMonth.map((m) => m.month)).toEqual(['2026-10', '2026-11', '2026-12'])
    expect(byMonth[1]).toMatchObject({ income: 0, operating: 0, capital: 0, netCashFlow: 0 })
    expect(byMonth[2]).toMatchObject({ income: 3000, capital: 500, netCashFlow: 2500 })
    expect(byMonth.reduce((s, m) => s + m.income, 0)).toBe(totals.income.net)
    expect(byMonth.reduce((s, m) => s + m.operating + m.capital, 0)).toBe(totals.expenses.total)
    expect(byMonth.reduce((s, m) => s + m.netCashFlow, 0)).toBe(totals.netCashFlow)
  })
})

describe('by category', () => {
  it("lists the biggest first, with each one's share and number of entries", () => {
    const { byCategory } = summarizePeriod(
      inputs({
        expenses: [
          expense({ categoryId: 'food', amount: 100 }),
          expense({ categoryId: 'rent', amount: 600 }),
          expense({ categoryId: 'rent', amount: 100 }),
          expense({ categoryId: 'capex', amount: 200 }),
        ],
      }),
      '2026-11-01',
      '2026-11-30'
    )

    expect(byCategory.map((c) => [c.categoryId, c.amount, c.share, c.count])).toEqual([
      ['rent', 700, 70, 2],
      ['capex', 200, 20, 1],
      ['food', 100, 10, 1],
    ])
    expect(byCategory[1]).toMatchObject({ kind: 'capital', name: 'CAPEX', color: '#112233' })
  })

  it('shows a category that is no longer known, rather than dropping its money', () => {
    const { byCategory, totals } = summarizePeriod(
      inputs({ expenses: [expense({ categoryId: 'gone', amount: 50 })] }),
      '2026-11-01',
      '2026-11-30'
    )
    expect(byCategory[0]).toMatchObject({ categoryId: 'gone', name: '—', amount: 50 })
    expect(totals.expenses.total).toBe(50)
  })

  it('has no shares when nothing was spent', () => {
    expect(summarizePeriod(inputs(), '2026-11-01', '2026-11-30').byCategory).toEqual([])
  })
})

describe('against the period before', () => {
  const data = inputs({
    invoices: [paid('2026-10-10', 8000), paid('2026-11-10', 10000)],
    expenses: [
      expense({ date: '2026-10-12', amount: 2000 }),
      expense({ date: '2026-11-12', amount: 3000 }),
    ],
  })

  it('says how much each number moved, and by what percent', () => {
    const summary = buildFinanceSummary(data, '2026-11-01', '2026-11-30')

    expect(summary.current.income.net).toBe(10000)
    expect(summary.previous.income.net).toBe(8000)
    expect(summary.change.income).toEqual({ amount: 2000, percent: 25 })
    expect(summary.change.expenses).toEqual({ amount: 1000, percent: 50 })
    expect(summary.change.operatingProfit).toEqual({ amount: 1000, percent: 16.7 })
  })

  it('has no percent when the earlier period had nothing', () => {
    const summary = buildFinanceSummary(
      inputs({ invoices: [paid('2026-11-10', 1000)] }),
      '2026-11-01',
      '2026-11-30'
    )
    expect(summary.change.income).toEqual({ amount: 1000, percent: null })
  })

  it('measures a change from a loss against its size, not its sign', () => {
    const summary = buildFinanceSummary(
      inputs({
        expenses: [
          expense({ date: '2026-10-05', amount: 1000 }),
          expense({ date: '2026-11-05', amount: 500 }),
        ],
      }),
      '2026-11-01',
      '2026-11-30'
    )
    // profit went from -1000 to -500: better by 500, which is 50% of the earlier loss
    expect(summary.change.operatingProfit).toEqual({ amount: 500, percent: 50 })
  })
})

describe('money received by hand', () => {
  it('counts cash and transfers, by the day they came in, alongside Finik', () => {
    const { totals } = summarizePeriod(
      inputs({
        payments: [
          ledgerPay({ amount: 4000, method: 'cash', date: '2026-11-03' }),
          ledgerPay({ amount: 6000, method: 'bank_transfer', date: '2026-11-20' }),
          ledgerPay({ amount: 2500, method: 'card', date: '2026-11-21' }),
        ],
        invoices: [paid('2026-11-05', 1000)],
      }),
      '2026-11-01',
      '2026-11-30'
    )
    expect(totals.income.received).toBe(13500)
    expect(totals.income.byMethod).toEqual({
      finik: 1000,
      cash: 4000,
      bank_transfer: 6000,
      card: 2500,
      other: 0,
    })
  })

  it('leaves out a payment that was taken back, and one from another period', () => {
    const { totals } = summarizePeriod(
      inputs({
        payments: [
          ledgerPay({ amount: 4000, voided: true }),
          ledgerPay({ amount: 999, date: '2026-10-31' }),
          ledgerPay({ amount: 1500 }),
        ],
      }),
      '2026-11-01',
      '2026-11-30'
    )
    expect(totals.income.received).toBe(1500)
  })

  it('is part of what the month earned and of profit and cash flow', () => {
    const { totals } = summarizePeriod(
      inputs({
        payments: [ledgerPay({ amount: 10000 })],
        expenses: [
          expense({ amount: 3000, categoryId: 'rent' }),
          expense({ amount: 4000, categoryId: 'capex' }),
        ],
      }),
      '2026-11-01',
      '2026-11-30'
    )
    expect(totals.operatingProfit).toBe(7000)
    expect(totals.netCashFlow).toBe(3000)
  })

  it('shows in the month it came in, and a refund takes it off', () => {
    const refunded = invoice({
      id: 'r',
      refunds: [
        {
          id: 'x',
          amount: 500,
          reason: 'x',
          method: 'cash',
          at: new Date('2026-12-04T06:00:00Z'),
          byUid: 'a',
        },
      ] as never,
    })
    const { byMonth, totals } = summarizePeriod(
      inputs({ payments: [ledgerPay({ amount: 3000, date: '2026-11-10' })], invoices: [refunded] }),
      '2026-11-01',
      '2026-12-31'
    )
    expect(byMonth.map((m) => [m.month, m.income])).toEqual([
      ['2026-11', 3000],
      ['2026-12', -500],
    ])
    expect(totals.income.net).toBe(2500)
  })

  it('compares with the period before like any other income', () => {
    const summary = buildFinanceSummary(
      inputs({
        payments: [
          ledgerPay({ amount: 8000, date: '2026-10-10' }),
          ledgerPay({ amount: 10000, date: '2026-11-10', method: 'bank_transfer' }),
        ],
      }),
      '2026-11-01',
      '2026-11-30'
    )
    expect(summary.change.income).toEqual({ amount: 2000, percent: 25 })
  })
})
