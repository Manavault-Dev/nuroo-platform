import { describe, it, expect } from 'vitest'
import type { BoardState } from '@/lib/b2b/api'
import {
  countBoard,
  matchesBoardFilter,
  monthName,
  monthOfDay,
  owedBy,
  shiftMonth,
} from '@/lib/b2b/paymentBoard'

const STATES: BoardState[] = ['paid', 'partial', 'overdue', 'pending', 'none']

describe('the filters', () => {
  it('show everyone, or one group', () => {
    for (const s of STATES) expect(matchesBoardFilter(s, 'all')).toBe(true)
    expect(matchesBoardFilter('paid', 'paid')).toBe(true)
    expect(matchesBoardFilter('overdue', 'paid')).toBe(false)
    expect(matchesBoardFilter('none', 'none')).toBe(true)
    expect(matchesBoardFilter('paid', 'none')).toBe(false)
  })

  it('count late, partly paid and waiting alike as owing, and nothing else', () => {
    expect(STATES.filter((s) => matchesBoardFilter(s, 'owe'))).toEqual([
      'partial',
      'overdue',
      'pending',
    ])
  })
})

describe('the counts on the chips', () => {
  it('split the children, and add up to all of them', () => {
    const counts = countBoard(STATES.map((state) => ({ state })).concat([{ state: 'overdue' }]))
    expect(counts).toEqual({ all: 6, owe: 4, paid: 1, none: 1 })
    expect(counts.owe + counts.paid + counts.none).toBe(counts.all)
  })

  it('are zeros for an empty list', () => {
    expect(countBoard([])).toEqual({ all: 0, owe: 0, paid: 0, none: 0 })
  })
})

describe('moving between months', () => {
  it('goes back and forward, across a year end', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01')
    expect(shiftMonth('2027-01', -1)).toBe('2026-12')
    expect(shiftMonth('2026-05', -5)).toBe('2025-12')
    expect(shiftMonth('2026-05', 0)).toBe('2026-05')
    expect(shiftMonth('2026-01', -13)).toBe('2024-12')
  })

  it('takes the month out of a day', () => {
    expect(monthOfDay('2026-12-05')).toBe('2026-12')
  })

  it("names a month in the reader's language", () => {
    expect(monthName('2026-12', 'en')).toBe('December 2026')
    expect(monthName('2027-01', 'en')).toBe('January 2027')
  })
})

describe('what is owed', () => {
  const row = (state: BoardState, total: number) => ({ state, debt: { total, overdue: 0 } })

  it('adds up the children who owe, and leaves out those who are settled', () => {
    expect(
      owedBy([row('overdue', 4000), row('partial', 2500.5), row('paid', 0), row('none', 0)])
    ).toBe(6500.5)
  })

  it('adds money without float drift', () => {
    expect(owedBy([row('pending', 0.1), row('pending', 0.2)])).toBe(0.3)
  })
})
