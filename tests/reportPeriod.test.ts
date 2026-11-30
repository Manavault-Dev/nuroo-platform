import { describe, it, expect } from 'vitest'
import { isValidRange, presetRange } from '@/lib/b2b/reportPeriod'

const at = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12)

describe('periods for the money report', () => {
  it('this month runs from the 1st to the last day, leap years included', () => {
    expect(presetRange('thisMonth', at(2026, 11, 15))).toEqual({
      from: '2026-11-01',
      to: '2026-11-30',
    })
    expect(presetRange('thisMonth', at(2024, 2, 10))).toEqual({
      from: '2024-02-01',
      to: '2024-02-29',
    })
    expect(presetRange('thisMonth', at(2026, 2, 10))).toEqual({
      from: '2026-02-01',
      to: '2026-02-28',
    })
  })

  it('last month steps back over the new year', () => {
    expect(presetRange('lastMonth', at(2026, 12, 3))).toEqual({
      from: '2026-11-01',
      to: '2026-11-30',
    })
    expect(presetRange('lastMonth', at(2026, 1, 3))).toEqual({
      from: '2025-12-01',
      to: '2025-12-31',
    })
  })

  it('the quarter is the three months the date is in', () => {
    expect(presetRange('thisQuarter', at(2026, 11, 30))).toEqual({
      from: '2026-10-01',
      to: '2026-12-31',
    })
    expect(presetRange('thisQuarter', at(2026, 1, 1))).toEqual({
      from: '2026-01-01',
      to: '2026-03-31',
    })
    expect(presetRange('thisQuarter', at(2026, 6, 30))).toEqual({
      from: '2026-04-01',
      to: '2026-06-30',
    })
  })

  it('the year is the calendar year', () => {
    expect(presetRange('thisYear', at(2026, 7, 4))).toEqual({
      from: '2026-01-01',
      to: '2026-12-31',
    })
  })

  it('every offered period is one the server accepts', () => {
    for (const preset of ['thisMonth', 'lastMonth', 'thisQuarter', 'thisYear'] as const) {
      expect(isValidRange(presetRange(preset, at(2026, 11, 15)))).toBe(true)
    }
  })
})

describe('a custom period', () => {
  it('needs two real days in order, at most a year long', () => {
    expect(isValidRange({ from: '2026-11-01', to: '2026-11-30' })).toBe(true)
    expect(isValidRange({ from: '2026-11-30', to: '2026-11-01' })).toBe(false)
    expect(isValidRange({ from: '', to: '2026-11-01' })).toBe(false)
    expect(isValidRange({ from: '2026-13-01', to: '2026-14-01' })).toBe(false)
    expect(isValidRange({ from: '2025-01-01', to: '2026-12-31' })).toBe(false)
  })
})
