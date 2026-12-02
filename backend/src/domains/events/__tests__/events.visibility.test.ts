import { describe, expect, it } from 'vitest'
import { DEFAULT_EVENT_DURATION_MS, eventEndMs, hasEventEnded } from '../events.visibility.js'

const NOW = Date.parse('2026-12-02T06:15:00.000Z')
const HOUR = 60 * 60 * 1000

describe('hasEventEnded', () => {
  it('keeps an event that has not started yet', () => {
    expect(hasEventEnded({ date: '2026-12-10T06:00:00.000Z' }, NOW)).toBe(false)
  })

  it('keeps an event that is running now, by its end date', () => {
    expect(
      hasEventEnded({ date: '2026-12-02T04:00:00.000Z', endDate: '2026-12-02T08:00:00.000Z' }, NOW)
    ).toBe(false)
  })

  it('drops an event once its end date has passed', () => {
    expect(
      hasEventEnded({ date: '2026-12-02T01:00:00.000Z', endDate: '2026-12-02T05:00:00.000Z' }, NOW)
    ).toBe(true)
  })

  it('treats the exact end moment as over', () => {
    expect(
      hasEventEnded({ date: '2026-12-02T04:00:00.000Z', endDate: '2026-12-02T06:15:00.000Z' }, NOW)
    ).toBe(true)
  })

  it('gives an event without an end the default length', () => {
    const justStarted = new Date(NOW - HOUR).toISOString()
    const longAgo = new Date(NOW - DEFAULT_EVENT_DURATION_MS - HOUR).toISOString()
    expect(hasEventEnded({ date: justStarted }, NOW)).toBe(false)
    expect(hasEventEnded({ date: longAgo }, NOW)).toBe(true)
  })

  it('ignores an end that comes before the start', () => {
    const date = new Date(NOW - HOUR).toISOString()
    const endDate = new Date(NOW - 2 * HOUR).toISOString()
    expect(hasEventEnded({ date, endDate }, NOW)).toBe(false)
  })

  it('treats the old November test event as over', () => {
    expect(hasEventEnded({ date: '2026-11-04T06:00:00.000Z', endDate: null }, NOW)).toBe(true)
  })

  it('drops an event whose date cannot be read', () => {
    expect(hasEventEnded({ date: 'soon' }, NOW)).toBe(true)
    expect(eventEndMs({ date: '' })).toBeNull()
  })
})
