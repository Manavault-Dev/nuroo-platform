import { describe, it, expect } from 'vitest'
import type { InvoiceDoc } from '../../payments/invoice.service.js'
import type { IncomeEvent, RefundEvent } from '../../payments/incomeLedger.js'
import type { CategoryDoc, ExpenseDoc } from '../expenseModel.js'
import { loadBranchFinance, summarizeBranchMoney } from '../branchFinance.js'
import { fakeFirestore, resetStore, store } from './fakeFirestore.js'

let n = 0
const received = (over: Partial<IncomeEvent> = {}): IncomeEvent => ({
  id: `e${++n}`,
  invoiceId: 'i1',
  childId: 'c1',
  branchId: 'b1',
  date: '2026-11-05',
  amount: 1000,
  method: 'cash',
  source: 'ledger',
  recordedBy: 'a',
  note: null,
  ...over,
})
const refund = (over: Partial<RefundEvent> = {}): RefundEvent => ({
  id: `r${++n}`,
  invoiceId: 'i1',
  childId: 'c1',
  branchId: 'b1',
  date: '2026-11-06',
  amount: 100,
  ...over,
})
const expense = (over: Partial<ExpenseDoc> = {}): ExpenseDoc => ({
  id: `x${++n}`,
  amount: 500,
  currency: 'KGS',
  date: '2026-11-10',
  categoryId: 'rent',
  branchId: 'b1',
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
const cat = (id: string, kind: 'operating' | 'capital'): CategoryDoc => ({
  id,
  name: id,
  color: '#000000',
  kind,
  archived: false,
  system: false,
  sortOrder: 0,
})
const owing = (over: Record<string, unknown> = {}) =>
  ({
    id: `o${++n}`,
    amount: 5000,
    status: 'pending',
    branchId: 'b1',
    paidAmount: 0,
    ...over,
  }) as InvoiceDoc

const run = (over: Partial<Parameters<typeof summarizeBranchMoney>[0]> = {}) =>
  summarizeBranchMoney({
    received: [],
    refunds: [],
    expenses: [],
    categories: [cat('rent', 'operating'), cat('capex', 'capital')],
    owing: [],
    branchIds: ['b1', 'b2'],
    month: '2026-11',
    ...over,
  })

describe('the money of each branch', () => {
  it('takes revenue from payments of every kind, less refunds', () => {
    const r = run({
      received: [
        received({ amount: 4000, method: 'cash' }),
        received({ amount: 6000, method: 'bank_transfer' }),
        received({ amount: 700, branchId: 'b2' }),
      ],
      refunds: [refund({ amount: 500 })],
    })
    expect(r.byBranch.get('b1')?.revenue).toBe(9500)
    expect(r.byBranch.get('b2')?.revenue).toBe(700)
    expect(r.total.revenue).toBe(10200)
  })

  it('counts what each branch spent, and leaves capital spending out of its profit', () => {
    const r = run({
      received: [received({ amount: 10000 })],
      expenses: [
        expense({ amount: 3000, categoryId: 'rent' }),
        expense({ amount: 4000, categoryId: 'capex' }),
        expense({ amount: 900, branchId: 'b2' }),
      ],
    })
    expect(r.byBranch.get('b1')).toMatchObject({ expenses: 7000, operatingProfit: 7000 })
    expect(r.byBranch.get('b2')).toMatchObject({ expenses: 900, operatingProfit: -900 })
  })

  it('counts only the month asked for', () => {
    const r = run({
      expenses: [
        expense({ date: '2026-10-31' }),
        expense({ date: '2026-11-30' }),
        expense({ date: '2026-12-01' }),
      ],
    })
    expect(r.total.expenses).toBe(500)
  })

  it('shows money that belongs to no branch apart, and the total still includes it', () => {
    const r = run({
      received: [received({ amount: 2000 }), received({ amount: 500, branchId: null })],
      expenses: [expense({ amount: 300, branchId: null }), expense({ amount: 100 })],
    })
    expect(r.unassigned).toMatchObject({ revenue: 500, expenses: 300, operatingProfit: 200 })
    expect(r.total).toMatchObject({ revenue: 2500, expenses: 400, operatingProfit: 2100 })
    expect(r.byBranch.get('b1')).toMatchObject({ revenue: 2000, expenses: 100 })
  })

  it('treats a branch that no longer exists as none', () => {
    const r = run({ received: [received({ branchId: 'gone', amount: 800 })], branchIds: ['b1'] })
    expect(r.unassigned.revenue).toBe(800)
    expect(r.byBranch.get('b1')?.revenue).toBe(0)
  })

  it('is owed what is left on unpaid invoices, so a part payment lowers it', () => {
    const r = run({
      owing: [
        owing({ amount: 10000, paidAmount: 4000 }),
        owing({ amount: 2000 }),
        owing({ branchId: 'b2', amount: 700 }),
      ],
    })
    expect(r.byBranch.get('b1')).toMatchObject({ unpaidCount: 2, unpaidAmount: 8000 })
    expect(r.byBranch.get('b2')).toMatchObject({ unpaidCount: 1, unpaidAmount: 700 })
    expect(r.total).toMatchObject({ unpaidCount: 3, unpaidAmount: 8700 })
  })

  it('does not count an invoice with nothing left as owed', () => {
    const r = run({ owing: [owing({ amount: 5000, paidAmount: 5000 })] })
    expect(r.total.unpaidCount).toBe(0)
  })

  it('adds money without float drift', () => {
    const r = run({ received: [received({ amount: 0.1 }), received({ amount: 0.2 })] })
    expect(r.total.revenue).toBe(0.3)
  })
})

describe('loading it', () => {
  const ts = (iso: string) => ({ toDate: () => new Date(iso) })

  it('reads payments, old Finik invoices, expenses and what is owed, and adds them up by branch', async () => {
    resetStore()
    store.set('organizations/o1/payments/p1', {
      invoiceId: 'a',
      childId: 'c1',
      amount: 4000,
      method: 'cash',
      date: '2026-11-03',
      branchId: 'b1',
      recordedBy: 'admin',
      source: 'manual',
      voided: false,
    })
    store.set('organizations/o1/payments/p2', {
      invoiceId: 'a',
      childId: 'c1',
      amount: 9999,
      method: 'cash',
      date: '2026-11-04',
      branchId: 'b1',
      recordedBy: 'admin',
      source: 'manual',
      voided: true,
    })
    store.set('organizations/o1/invoices/old', {
      orgId: 'o1',
      childId: 'c2',
      amount: 6000,
      status: 'paid',
      branchId: 'b2',
      dueDate: '2026-11-10',
      sourceType: 'monthly_tuition',
      refunds: [],
      paidAt: ts('2026-11-12T06:00:00Z'),
      createdAt: ts('2026-11-01T06:00:00Z'),
      updatedAt: ts('2026-11-01T06:00:00Z'),
    })
    store.set('organizations/o1/invoices/open', {
      orgId: 'o1',
      childId: 'c1',
      amount: 10000,
      paidAmount: 4000,
      status: 'pending',
      branchId: 'b1',
      dueDate: '2026-11-25',
      sourceType: 'monthly_tuition',
      refunds: [],
      createdAt: ts('2026-11-01T06:00:00Z'),
      updatedAt: ts('2026-11-01T06:00:00Z'),
    })
    store.set('organizations/o1/expenses/x1', {
      amount: 2500,
      currency: 'KGS',
      date: '2026-11-15',
      categoryId: 'rent',
      branchId: 'b1',
      paymentMethod: 'cash',
      createdBy: 'a',
      createdAt: new Date(),
      updatedAt: new Date(),
    })
    store.set('organizations/o1/expenseCategories/rent', {
      name: 'Аренда',
      color: '#000000',
      kind: 'operating',
      archived: false,
      system: true,
      sortOrder: 0,
    })

    const r = await loadBranchFinance(fakeFirestore as never, 'o1', '2026-11', ['b1', 'b2'])

    expect(r.byBranch.get('b1')).toMatchObject({
      revenue: 4000,
      expenses: 2500,
      operatingProfit: 1500,
      unpaidAmount: 6000,
    })
    expect(r.byBranch.get('b2')).toMatchObject({ revenue: 6000, expenses: 0 })
    expect(r.total).toMatchObject({ revenue: 10000, expenses: 2500, unpaidCount: 1 })
  })
})
