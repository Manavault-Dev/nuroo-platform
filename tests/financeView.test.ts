import { describe, it, expect } from 'vitest'
import { barPercent, changeTone, formatPercent, monthLabel, niceMax } from '@/lib/b2b/financeView'

describe('is a change good news', () => {
  it('rewards more of what should grow, and less of what should shrink', () => {
    expect(changeTone(500, true)).toBe('good')
    expect(changeTone(-500, true)).toBe('bad')
    expect(changeTone(-500, false)).toBe('good')
    expect(changeTone(500, false)).toBe('bad')
  })

  it('is neither when nothing moved', () => {
    expect(changeTone(0, true)).toBe('flat')
    expect(changeTone(0, false)).toBe('flat')
  })
})

describe('the top of a chart', () => {
  it.each([
    [0, 1],
    [-5, 1],
    [Number.NaN, 1],
    [1, 1],
    [1.2, 2],
    [7, 10],
    [180, 200],
    [345000, 500000],
    [500000, 500000],
    [500001, 1000000],
  ])('rounds %d up to %d', (value, expected) => {
    expect(niceMax(value)).toBe(expected)
  })
})

describe('the height of a bar', () => {
  it('is a share of the chart', () => {
    expect(barPercent(50, 200)).toBe(25)
    expect(barPercent(200, 200)).toBe(100)
  })

  it('never goes past the top or below the bottom', () => {
    expect(barPercent(300, 200)).toBe(100)
    expect(barPercent(-40, 200)).toBe(0)
    expect(barPercent(0, 200)).toBe(0)
    expect(barPercent(10, 0)).toBe(0)
  })
})

describe('labels', () => {
  it("names a month in the reader's language", () => {
    expect(monthLabel('2026-12', 'en')).toBe('Dec 26')
    expect(monthLabel('2027-01', 'en')).toBe('Jan 27')
  })

  it('writes a percent with its sign', () => {
    expect(formatPercent(25, 'en')).toBe('+25%')
    expect(formatPercent(-16.7, 'en')).toBe('-16.7%')
    expect(formatPercent(0, 'en')).toBe('0%')
  })
})
