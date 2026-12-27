import { describe, expect, it } from 'vitest'
import { isoToLocalInput } from '@/lib/b2b/dateInput'

describe('isoToLocalInput', () => {
  it('shows the local clock time of a stored moment, not its UTC time', () => {
    // 12:00 on the viewer's own clock, however far from UTC that is.
    const noonLocal = new Date(2026, 10, 4, 12, 0)
    expect(isoToLocalInput(noonLocal.toISOString())).toBe('2026-11-04T12:00')
  })

  it('does not move an event when it is opened and saved again', () => {
    const stored = new Date(2026, 10, 4, 12, 30).toISOString()
    const shownInForm = isoToLocalInput(stored)
    // What the cabinet sends on save: the form value read as local time.
    const saved = new Date(shownInForm).toISOString()
    expect(saved).toBe(stored)
  })

  it('pads single digits', () => {
    expect(isoToLocalInput(new Date(2026, 0, 5, 7, 5).toISOString())).toBe('2026-01-05T07:05')
  })

  it('returns an empty field for nothing or nonsense', () => {
    expect(isoToLocalInput(null)).toBe('')
    expect(isoToLocalInput(undefined)).toBe('')
    expect(isoToLocalInput('')).toBe('')
    expect(isoToLocalInput('not a date')).toBe('')
  })
})
