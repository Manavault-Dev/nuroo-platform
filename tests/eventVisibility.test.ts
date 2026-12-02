import { describe, expect, it } from 'vitest'
import { DEFAULT_EVENT_DURATION_MS, hasEventEnded } from '@/lib/b2b/eventVisibility'

const NOW = new Date('2026-12-02T06:15:00.000Z').getTime()
const HOUR = 60 * 60 * 1000

describe('hasEventEnded', () => {
  it('keeps an event that has not started yet', () => {
    expect(hasEventEnded('2026-12-10T06:00:00.000Z', null, NOW)).toBe(false)
  })

  it('keeps an event that is running now, by its end date', () => {
    expect(hasEventEnded('2026-12-02T04:00:00.000Z', '2026-12-02T08:00:00.000Z', NOW)).toBe(false)
  })

  it('flags an event whose end date has passed', () => {
    expect(hasEventEnded('2026-12-02T01:00:00.000Z', '2026-12-02T05:00:00.000Z', NOW)).toBe(true)
  })

  it('treats the exact end moment as over, like the server', () => {
    expect(hasEventEnded('2026-12-02T04:00:00.000Z', '2026-12-02T06:15:00.000Z', NOW)).toBe(true)
  })

  it('gives an event without an end the default length', () => {
    expect(hasEventEnded(new Date(NOW - HOUR).toISOString(), null, NOW)).toBe(false)
    expect(
      hasEventEnded(new Date(NOW - DEFAULT_EVENT_DURATION_MS - HOUR).toISOString(), null, NOW)
    ).toBe(true)
  })

  it('ignores an end that comes before the start', () => {
    expect(
      hasEventEnded(new Date(NOW - HOUR).toISOString(), new Date(NOW - 2 * HOUR).toISOString(), NOW)
    ).toBe(false)
  })

  it('understands the local date-time the form produces', () => {
    expect(hasEventEnded('2020-01-01T12:00', '2020-01-01T14:00', NOW)).toBe(true)
    expect(hasEventEnded('2099-01-01T12:00', null, NOW)).toBe(false)
  })

  it('stays quiet when there is no usable date', () => {
    expect(hasEventEnded('', null, NOW)).toBe(false)
    expect(hasEventEnded(undefined, null, NOW)).toBe(false)
    expect(hasEventEnded('not a date', null, NOW)).toBe(false)
  })
})
