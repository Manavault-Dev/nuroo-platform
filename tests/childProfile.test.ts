import { describe, expect, it } from 'vitest'
import type { ChildAttendance, Diagnostic, Invoice } from '@/lib/b2b/api'
import {
  attendanceRate,
  countStatuses,
  daysOfMonth,
  diagnosticChanges,
  entryFeeOf,
  financeFigures,
  monthGrid,
  shiftMonth,
} from '@/lib/b2b/childProfile'

const diag = (
  id: string,
  date: string,
  area: string,
  scores: Diagnostic['scores']
): Diagnostic => ({
  id,
  date,
  area,
  scores,
  conclusion: null,
  recommendations: null,
  visibleToParent: false,
  authorId: 'a',
  authorName: 'A',
  createdAt: `${date}T08:00:00.000Z`,
})

describe('how a diagnostic differs from the one before', () => {
  const list = [
    diag('3', '2026-12-01', 'Логопед', { speech: 4, attention: 3, memory: 5 }),
    diag('2', '2026-11-01', 'Дефектолог', { speech: 1 }),
    diag('1', '2026-09-01', 'логопед', { speech: 2, attention: 3 }),
  ]

  it('compares with the earlier one of the same field, whatever the letter case', () => {
    expect(diagnosticChanges(list, list[0])).toEqual({ speech: 2, attention: 0 })
  })

  it('shows nothing for the first diagnostic of a field', () => {
    expect(diagnosticChanges(list, list[2])).toEqual({})
    expect(diagnosticChanges(list, list[1])).toEqual({})
  })

  it('shows a fall as a negative number', () => {
    const worse = [diag('b', '2026-12-05', 'Логопед', { speech: 1 }), list[0]]
    expect(diagnosticChanges(worse, worse[0])).toEqual({ speech: -3 })
  })
})

describe('attendance of a month', () => {
  const days: ChildAttendance['days'] = [
    { date: '2026-12-03', status: 'absent' },
    { date: '2026-12-02', status: 'late' },
    { date: '2026-12-01', status: 'present' },
    { date: '2026-11-30', status: 'present' },
  ]

  it('counts the statuses and the share of days the child came', () => {
    const counts = countStatuses(daysOfMonth(days, '2026-12'))
    expect(counts).toEqual({ present: 1, absent: 1, late: 1 })
    expect(attendanceRate(counts)).toBe(67)
    expect(attendanceRate({ present: 0, absent: 0, late: 0 })).toBeNull()
  })

  it('lays December 2026 out in Monday-first weeks, 1 December being a Tuesday', () => {
    const weeks = monthGrid('2026-12', days, null)
    expect(weeks[0].map((c) => c?.day ?? null)).toEqual([null, 1, 2, 3, 4, 5, 6])
    expect(weeks.every((w) => w.length === 7)).toBe(true)
    const flat = weeks.flat().filter(Boolean)
    expect(flat).toHaveLength(31)
    expect(flat[0]?.status).toBe('present')
    expect(flat[1]?.status).toBe('late')
    expect(flat[2]?.status).toBe('absent')
    expect(flat[10]?.status).toBeNull()
  })

  it('marks the days of a vacation that have no record of their own', () => {
    const weeks = monthGrid('2026-12', days, {
      from: '2026-12-05',
      to: '2026-12-07',
      reason: 'sick',
      note: null,
    })
    const flat = weeks.flat().filter(Boolean)
    expect(flat.filter((c) => c?.status === 'vacation').map((c) => c?.day)).toEqual([5, 6, 7])
    // a day that was marked keeps its mark even inside the vacation
    const marked = monthGrid('2026-12', [{ date: '2026-12-05', status: 'present' }], {
      from: '2026-12-05',
      to: null,
      reason: 'freeze',
      note: null,
    })
    expect(marked.flat().find((c) => c?.day === 5)?.status).toBe('present')
  })

  it('moves a month forward and back across a year', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01')
    expect(shiftMonth('2026-01', -1)).toBe('2025-12')
  })
})

describe('the money of a child', () => {
  const inv = (over: Partial<Invoice>): Invoice => ({
    id: 'i',
    parentId: 'p',
    childId: 'c',
    amount: 1000,
    currency: 'KGS',
    status: 'pending',
    dueDate: '2026-12-10',
    createdAt: '2026-12-01T00:00:00Z',
    description: 'x',
    ...over,
  })

  it('finds the entry fee, and not a canceled one', () => {
    expect(entryFeeOf([inv({ id: 'a' }), inv({ id: 'b', chargeKind: 'entry_fee' })])?.id).toBe('b')
    expect(entryFeeOf([inv({ chargeKind: 'entry_fee', status: 'canceled' })])).toBeNull()
  })

  it('gives the last day money came in, and what is owed up to today', () => {
    const f = financeFigures(
      [
        inv({ status: 'paid', paidAt: '2026-10-12T05:00:00Z', dueDate: '2026-10-10' }),
        inv({ status: 'paid', paidAt: '2026-11-09T05:00:00Z', dueDate: '2026-11-10' }),
        inv({ status: 'pending', dueDate: '2026-12-01', amount: 5000, paidAmount: 2000 }),
        inv({ status: 'pending', dueDate: '2026-12-28', amount: 9000 }),
        inv({ status: 'canceled', dueDate: '2026-12-01', amount: 700 }),
      ],
      '2026-12-05'
    )
    expect(f).toEqual({ lastPaidOn: '2026-11-09', owed: 3000 })
  })
})
