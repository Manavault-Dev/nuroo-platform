import { describe, it, expect } from 'vitest'
import {
  defaultPlanStart,
  monthOfDay,
  pastMonthRows,
  monthsBetween,
  pastMonthList,
  planStartOptions,
  type PastInvoice,
} from '@/lib/b2b/pastPayments'

const fee = (month: string, over: Partial<PastInvoice> = {}): PastInvoice => ({
  status: 'pending',
  amount: 10000,
  paidAmount: 0,
  periodStart: `${month}-01`,
  sourceType: 'monthly_tuition',
  ...over,
})

describe('pastMonthRows', () => {
  it('lists every month from the plan start to this one with where it stands', () => {
    const rows = pastMonthRows({
      from: '2026-09',
      today: '2026-12-05',
      invoices: [
        fee('2026-09', { status: 'paid', paidAmount: 10000 }),
        fee('2026-10', { paidAmount: 4000 }),
        fee('2026-11'),
      ],
    })
    expect(rows).toEqual([
      { month: '2026-09', state: 'paid', amount: 10000, left: 0 },
      { month: '2026-10', state: 'owed', amount: 10000, left: 6000 },
      { month: '2026-11', state: 'owed', amount: 10000, left: 10000 },
      { month: '2026-12', state: 'none', amount: 0, left: 0 },
    ])
  })

  it('goes over a year end, ignores other kinds of charge and canceled ones', () => {
    const rows = pastMonthRows({
      from: '2026-11',
      today: '2027-01-15',
      invoices: [
        fee('2026-12', { sourceType: 'manual' }),
        fee('2027-01', { status: 'canceled' }),
        fee('2026-11'),
      ],
    })
    expect(rows.map((r) => [r.month, r.state])).toEqual([
      ['2026-11', 'owed'],
      ['2026-12', 'none'],
      ['2027-01', 'none'],
    ])
  })

  it('has nothing for a plan that starts later than today', () => {
    expect(pastMonthRows({ from: '2027-03', today: '2026-12-05', invoices: [] })).toEqual([])
  })
})

describe('the month a plan starts in', () => {
  it('is the admission month by default, never later than this month', () => {
    expect(defaultPlanStart({ today: '2026-12-05', admission: '2026-09-14' })).toBe('2026-09')
    expect(defaultPlanStart({ today: '2026-12-05', admission: '2027-02-01' })).toBe('2026-12')
    expect(defaultPlanStart({ today: '2026-12-05' })).toBe('2026-12')
  })

  it('keeps the start of a plan that already exists', () => {
    expect(
      defaultPlanStart({ today: '2026-12-05', admission: '2026-09-14', current: '2026-11' })
    ).toBe('2026-11')
  })

  it('offers two years back at least, and reaches further back for an older admission', () => {
    const plain = planStartOptions({ today: '2026-12-05' })
    expect(plain[0]).toBe('2026-12')
    expect(plain.at(-1)).toBe('2024-12')
    const older = planStartOptions({ today: '2026-12-05', admission: '2023-09-01' })
    expect(older.at(-1)).toBe('2023-09')
  })

  it('reads a month from a day, or nothing', () => {
    expect(monthOfDay('2026-09-14')).toBe('2026-09')
    expect(monthOfDay('2026-09-14T00:00:00.000Z')).toBe('2026-09')
    expect(monthOfDay(null)).toBeNull()
    expect(monthOfDay('soon')).toBeNull()
  })
})

describe('the list of past months', () => {
  it('goes back a year by default, oldest first, without the month still going', () => {
    const rows = pastMonthList({ today: '2026-12-05', invoices: [] })
    expect(rows).toHaveLength(12)
    expect(rows[0].month).toBe('2025-12')
    expect(rows.at(-1)?.month).toBe('2026-11')
    expect(rows.every((r) => r.state === 'none')).toBe(true)
  })

  it('reaches back to the admission month when it is known, over a year end', () => {
    const rows = pastMonthList({ today: '2026-12-05', admission: '2025-09-14', invoices: [] })
    expect(rows[0].month).toBe('2025-09')
    expect(rows).toHaveLength(15)
  })

  it('shows another year earlier on request, but not when the admission is known', () => {
    expect(pastMonthList({ today: '2026-12-05', invoices: [], earlier: 1 })).toHaveLength(24)
    expect(
      pastMonthList({ today: '2026-12-05', admission: '2026-06-01', invoices: [], earlier: 3 })
    ).toHaveLength(6)
  })

  it('marks months that already have a charge as owed (with what is left) or paid', () => {
    const rows = pastMonthList({
      today: '2026-12-05',
      admission: '2026-08-01',
      planFrom: '2026-09',
      invoices: [
        fee('2026-09', { status: 'paid', paidAmount: 10000 }),
        fee('2026-10', { paidAmount: 4000 }),
        fee('2026-11', { status: 'canceled' }),
      ],
    })
    expect(rows.map((r) => [r.month, r.state, r.left])).toEqual([
      ['2026-08', 'none', 0],
      ['2026-09', 'paid', 0],
      ['2026-10', 'owed', 6000],
      ['2026-11', 'none', 0],
    ])
  })

  it('has nothing when the child was admitted this month', () => {
    expect(pastMonthList({ today: '2026-12-05', admission: '2026-12-01', invoices: [] })).toEqual(
      []
    )
  })
})
