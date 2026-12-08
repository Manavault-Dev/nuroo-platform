import { describe, it, expect } from 'vitest'
import type { InvoiceDoc } from '../invoice.service.js'
import type { LedgerPayment } from '../invoicePayments.js'
import { incomeEvents } from '../incomeLedger.js'

let n = 0
const payment = (over: Partial<LedgerPayment> = {}): LedgerPayment => ({
  id: `p${++n}`,
  invoiceId: 'i1',
  childId: 'c1',
  parentId: '',
  amount: 1000,
  currency: 'KGS',
  method: 'cash',
  date: '2026-12-03',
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
const invoice = (over: Record<string, unknown> = {}) =>
  ({
    id: `i${++n}`,
    childId: 'c1',
    amount: 5000,
    status: 'pending',
    branchId: null,
    refunds: [],
    ledger: false,
    ...over,
  }) as InvoiceDoc

const run = (
  invoices: InvoiceDoc[],
  payments: LedgerPayment[],
  from = '2026-12-01',
  to = '2026-12-31'
) => incomeEvents({ invoices, payments, from, to })

describe('money that came in, from the payments ledger', () => {
  it('is each payment on the day it was received, with how and by whom', () => {
    const { received } = run([], [payment({ amount: 4000, method: 'bank_transfer', note: 'мама' })])
    expect(received).toEqual([
      expect.objectContaining({
        amount: 4000,
        method: 'bank_transfer',
        date: '2026-12-03',
        source: 'ledger',
        recordedBy: 'admin1',
        note: 'мама',
      }),
    ])
  })

  it('leaves out a payment that was taken back, and one dated outside the period', () => {
    const { received } = run(
      [],
      [
        payment({ voided: true }),
        payment({ date: '2026-11-30' }),
        payment({ date: '2027-01-01' }),
        payment({ date: '2026-12-01' }),
        payment({ date: '2026-12-31' }),
      ]
    )
    expect(received.map((e) => e.date)).toEqual(['2026-12-01', '2026-12-31'])
  })

  it('does not name a person for money the system recorded', () => {
    const { received } = run(
      [],
      [payment({ method: 'finik', source: 'provider', recordedBy: 'provider' })]
    )
    expect(received[0].recordedBy).toBeNull()
  })
})

describe('invoices Finik paid before the ledger existed', () => {
  it('count as one payment on the day they were paid', () => {
    const { received } = run(
      [
        invoice({
          id: 'old',
          status: 'paid',
          paidAt: new Date('2026-12-04T06:00:00Z'),
          amount: 7000,
        }),
      ],
      []
    )
    expect(received).toEqual([
      expect.objectContaining({
        id: 'legacy_old',
        amount: 7000,
        method: 'finik',
        date: '2026-12-04',
        source: 'legacy',
      }),
    ])
  })

  it("read the day in the organization's own time", () => {
    const late = invoice({ status: 'paid', paidAt: new Date('2026-11-30T20:00:00Z') })
    expect(run([late], [], '2026-11-01', '2026-11-30').received).toHaveLength(0)
    expect(run([late], [], '2026-12-01', '2026-12-31').received).toHaveLength(1)
  })

  it('are not counted twice when the ledger has them', () => {
    const { received } = run(
      [
        invoice({
          id: 'x',
          status: 'paid',
          ledger: true,
          paidAt: new Date('2026-12-04T06:00:00Z'),
        }),
      ],
      [payment({ invoiceId: 'x', amount: 5000, method: 'finik' })]
    )
    expect(received).toHaveLength(1)
    expect(received[0].source).toBe('ledger')
  })

  it('do not count unpaid invoices', () => {
    expect(
      run([invoice({ status: 'pending' }), invoice({ status: 'overdue' })], []).received
    ).toEqual([])
  })
})

describe('money given back', () => {
  const refund = (at: string, amount: number) => ({
    id: `r${++n}`,
    amount,
    reason: 'x',
    method: 'cash',
    at: new Date(at),
    byUid: 'a',
  })

  it('is each refund on the day it was given back', () => {
    const { refunds } = run(
      [
        invoice({
          id: 'r',
          refunds: [
            refund('2026-12-05T06:00:00Z', 300),
            refund('2026-11-05T06:00:00Z', 100),
          ] as never,
        }),
      ],
      []
    )
    expect(refunds).toEqual([
      expect.objectContaining({ invoiceId: 'r', amount: 300, date: '2026-12-05' }),
    ])
  })
})

describe('one movement of money counts once', () => {
  it('adds up manual payments, Finik payments and old invoices without overlap', () => {
    const { received } = run(
      [
        invoice({
          id: 'old',
          status: 'paid',
          paidAt: new Date('2026-12-02T06:00:00Z'),
          amount: 1000,
        }),
        invoice({
          id: 'new',
          status: 'paid',
          ledger: true,
          paidAt: new Date('2026-12-03T06:00:00Z'),
          amount: 2000,
        }),
      ],
      [
        payment({ invoiceId: 'new', amount: 500, method: 'cash' }),
        payment({ invoiceId: 'new', amount: 1500, method: 'bank_transfer' }),
      ]
    )
    expect(received.reduce((s, e) => s + e.amount, 0)).toBe(3000)
    expect(received).toHaveLength(3)
  })
})
