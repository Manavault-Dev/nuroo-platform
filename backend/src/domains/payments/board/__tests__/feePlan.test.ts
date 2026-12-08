import { describe, it, expect } from 'vitest'
import {
  adjustMonthSchema,
  chargeDueDate,
  chargeId,
  chargeMonths,
  docToPlan,
  monthRange,
  setPlanSchema,
} from '../feePlan.js'

describe('a plan as a person sets it', () => {
  it('is an amount and a day', () => {
    expect(setPlanSchema.safeParse({ amount: 32000, dueDay: 26 }).success).toBe(true)
    expect(setPlanSchema.safeParse({ amount: 32000, dueDay: 31, from: '2026-12' }).success).toBe(
      true
    )
  })

  it.each([
    [{ amount: 0, dueDay: 5 }],
    [{ amount: -1, dueDay: 5 }],
    [{ amount: 100.123, dueDay: 5 }],
    [{ amount: 100, dueDay: 0 }],
    [{ amount: 100, dueDay: 32 }],
    [{ amount: 100, dueDay: 5.5 }],
    [{ amount: 100, dueDay: 5, from: '2026-13' }],
    [{ amount: 100, dueDay: 5, parentId: 'x' }],
  ])('refuses %j', (body) => {
    expect(setPlanSchema.safeParse(body).success).toBe(false)
  })
})

describe('changing one month', () => {
  it('may ask for less, or nothing at all', () => {
    expect(adjustMonthSchema.safeParse({ amount: 20000 }).success).toBe(true)
    expect(adjustMonthSchema.safeParse({ amount: 0 }).success).toBe(true)
    expect(adjustMonthSchema.safeParse({ amount: -1 }).success).toBe(false)
    expect(adjustMonthSchema.safeParse({ amount: 1.005 }).success).toBe(false)
  })
})

describe('a plan stored on a child', () => {
  it('is read back when it is whole', () => {
    expect(docToPlan({ fee: { amount: 32000, dueDay: 26, from: '2026-10' } })).toEqual({
      amount: 32000,
      dueDay: 26,
      from: '2026-10',
    })
  })

  it.each([
    [undefined],
    [{}],
    [{ fee: null }],
    [{ fee: { amount: 0, dueDay: 5, from: '2026-10' } }],
    [{ fee: { amount: 100, dueDay: 40, from: '2026-10' } }],
    [{ fee: { amount: 100, dueDay: 5, from: 'soon' } }],
  ])('is no plan for %j', (data) => {
    expect(docToPlan(data as Record<string, unknown> | undefined)).toBeNull()
  })
})

describe('the months a plan charges', () => {
  const plan = { amount: 1, dueDay: 5, from: '2026-10' }

  it('are from its start up to this month, oldest first', () => {
    expect(chargeMonths(plan, '2026-12')).toEqual(['2026-10', '2026-11', '2026-12'])
    expect(chargeMonths(plan, '2026-10')).toEqual(['2026-10'])
  })

  it('are none before the plan begins', () => {
    expect(chargeMonths(plan, '2026-09')).toEqual([])
  })

  it('cross a year end', () => {
    expect(chargeMonths({ ...plan, from: '2026-11' }, '2027-02')).toEqual([
      '2026-11',
      '2026-12',
      '2027-01',
      '2027-02',
    ])
  })

  it('stop at ten years, so a typo in the year is not ten years of debt', () => {
    expect(chargeMonths({ ...plan, from: '2000-01' }, '2026-12').length).toBeLessThanOrEqual(121)
  })
})

describe("a month's charge", () => {
  it('has an id fixed by child and month', () => {
    expect(chargeId('c1', '2026-12')).toBe('fee_c1_2026-12')
  })

  it('falls due on the day, or the last day of a short month', () => {
    expect(chargeDueDate('2026-12', 26)).toBe('2026-12-26')
    expect(chargeDueDate('2026-02', 31)).toBe('2026-02-28')
    expect(chargeDueDate('2028-02', 31)).toBe('2028-02-29')
  })

  it('knows its first and last day', () => {
    expect(monthRange('2026-12')).toEqual({ first: '2026-12-01', last: '2026-12-31' })
    expect(monthRange('2026-02')).toEqual({ first: '2026-02-01', last: '2026-02-28' })
  })
})
