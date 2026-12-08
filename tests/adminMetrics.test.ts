import { describe, expect, it } from 'vitest'
import { bucketFor, groupDays, isMetricsRange, metricsRange } from '@/lib/b2b/adminMetrics'

const TODAY = new Date(2026, 11, 9) // 9 December 2026, local time

describe('metricsRange', () => {
  it('counts the last days including today', () => {
    expect(metricsRange('last7', TODAY)).toEqual({ from: '2026-12-03', to: '2026-12-09' })
    expect(metricsRange('last30', TODAY)).toEqual({ from: '2026-11-10', to: '2026-12-09' })
    expect(metricsRange('last90', TODAY).from).toBe('2026-09-11')
  })

  it('uses calendar periods for months, quarters and the year', () => {
    expect(metricsRange('lastMonth', TODAY)).toEqual({ from: '2026-11-01', to: '2026-11-30' })
    expect(metricsRange('thisYear', TODAY)).toEqual({ from: '2026-01-01', to: '2026-12-31' })
  })
})

describe('isMetricsRange', () => {
  it('accepts up to the server limit and refuses broken ranges', () => {
    expect(isMetricsRange({ from: '2024-01-01', to: '2026-12-31' })).toBe(true)
    expect(isMetricsRange({ from: '2023-01-01', to: '2026-12-31' })).toBe(false)
    expect(isMetricsRange({ from: '2026-12-09', to: '2026-12-01' })).toBe(false)
    expect(isMetricsRange({ from: '', to: '2026-12-01' })).toBe(false)
  })
})

describe('groupDays', () => {
  const days = [
    { day: '2026-11-29', n: 1 }, // Sunday
    { day: '2026-11-30', n: 2 }, // Monday
    { day: '2026-12-01', n: 3 },
  ]

  it('picks days, weeks or months by the length of the range', () => {
    expect([bucketFor(31), bucketFor(90), bucketFor(365)]).toEqual(['day', 'week', 'month'])
  })

  it('sums into weeks from Monday and into months, counting the days of each', () => {
    expect(groupDays(days, ['n'], 'week')).toEqual([
      { key: '2026-11-23', days: 1, n: 1 },
      { key: '2026-11-30', days: 2, n: 5 },
    ])
    expect(groupDays(days, ['n'], 'month')).toEqual([
      { key: '2026-11-01', days: 2, n: 3 },
      { key: '2026-12-01', days: 1, n: 3 },
    ])
    expect(groupDays(days, ['n'], 'day')).toHaveLength(3)
  })
})
