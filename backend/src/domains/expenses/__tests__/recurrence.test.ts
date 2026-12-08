import { describe, it, expect } from 'vitest'
import {
  addDays,
  daysBetween,
  daysInMonth,
  dueInMonth,
  nextDueAfter,
  recurringStatus,
} from '../recurrence.js'

describe('the day a monthly payment falls on', () => {
  it('knows how long each month is, leap years too', () => {
    expect(daysInMonth(2026, 2)).toBe(28)
    expect(daysInMonth(2028, 2)).toBe(29)
    expect(daysInMonth(2026, 4)).toBe(30)
    expect(daysInMonth(2026, 12)).toBe(31)
  })

  it('moves a 31st to the last day of a shorter month', () => {
    expect(dueInMonth(2026, 2, 31)).toBe('2026-02-28')
    expect(dueInMonth(2028, 2, 31)).toBe('2028-02-29')
    expect(dueInMonth(2026, 4, 31)).toBe('2026-04-30')
    expect(dueInMonth(2026, 3, 31)).toBe('2026-03-31')
  })

  it('comes back to the 31st after a short month, instead of staying on the 28th', () => {
    let due = '2026-01-31'
    const seen: string[] = []
    for (let i = 0; i < 4; i++) {
      due = nextDueAfter(due, 31)
      seen.push(due)
    }
    expect(seen).toEqual(['2026-02-28', '2026-03-31', '2026-04-30', '2026-05-31'])
  })

  it('turns the year', () => {
    expect(nextDueAfter('2026-12-15', 15)).toBe('2027-01-15')
    expect(nextDueAfter('2026-12-31', 31)).toBe('2027-01-31')
  })

  it('keeps an ordinary day of the month', () => {
    expect(nextDueAfter('2026-11-05', 5)).toBe('2026-12-05')
  })
})

describe('counting days', () => {
  it('adds and subtracts across month ends', () => {
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02')
    expect(addDays('2026-05-10', 0)).toBe('2026-05-10')
  })

  it('counts whole days, later being positive', () => {
    expect(daysBetween('2026-11-01', '2026-11-10')).toBe(9)
    expect(daysBetween('2026-11-10', '2026-11-01')).toBe(-9)
    expect(daysBetween('2026-02-28', '2026-03-01')).toBe(1)
    expect(daysBetween('2026-11-05', '2026-11-05')).toBe(0)
  })
})

describe('the state of a payment', () => {
  const base = { lastPaidFor: null as string | null, remindDaysBefore: 3 }

  it('is planned while it is ahead, and nothing was paid yet', () => {
    expect(recurringStatus({ ...base, nextDue: '2026-12-10', today: '2026-12-01' })).toBe('planned')
  })

  it('is overdue the day after its date, not on the day itself', () => {
    expect(recurringStatus({ ...base, nextDue: '2026-12-10', today: '2026-12-10' })).toBe('planned')
    expect(recurringStatus({ ...base, nextDue: '2026-12-10', today: '2026-12-11' })).toBe('overdue')
  })

  it('is overdue even if an earlier month was paid', () => {
    expect(
      recurringStatus({
        nextDue: '2026-12-10',
        lastPaidFor: '2026-11-10',
        remindDaysBefore: 3,
        today: '2026-12-20',
      })
    ).toBe('overdue')
  })

  it('is paid after the last payment, until the next one is within its reminder', () => {
    const paid = { nextDue: '2027-01-10', lastPaidFor: '2026-12-10', remindDaysBefore: 3 }
    expect(recurringStatus({ ...paid, today: '2026-12-11' })).toBe('paid')
    expect(recurringStatus({ ...paid, today: '2027-01-06' })).toBe('paid')
    expect(recurringStatus({ ...paid, today: '2027-01-07' })).toBe('planned')
    expect(recurringStatus({ ...paid, today: '2027-01-10' })).toBe('planned')
  })

  it('with no reminder days, is paid right up to the day it falls due', () => {
    const paid = { nextDue: '2027-01-10', lastPaidFor: '2026-12-10', remindDaysBefore: 0 }
    expect(recurringStatus({ ...paid, today: '2027-01-09' })).toBe('paid')
    expect(recurringStatus({ ...paid, today: '2027-01-10' })).toBe('planned')
  })
})
