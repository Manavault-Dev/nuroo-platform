import { describe, it, expect } from 'vitest'
import {
  HOLD_HOURS,
  bookingInvoiceDescription,
  bookingNeedsPayment,
  holdDeadline,
  isHoldExpired,
} from '../bookingPayment.js'

describe('what is charged', () => {
  it('charges only a real price, at an organization that can be paid', () => {
    expect(bookingNeedsPayment({ price: 1500, providerConnected: true })).toBe(true)
    expect(bookingNeedsPayment({ price: 0, providerConnected: true })).toBe(false)
    expect(bookingNeedsPayment({ price: 1500, providerConnected: false })).toBe(false)
    for (const price of [undefined, null, NaN, -5, '1500', Infinity * 0]) {
      expect(bookingNeedsPayment({ price, providerConnected: true })).toBe(false)
    }
  })

  it('describes the invoice by what was booked and when', () => {
    expect(
      bookingInvoiceDescription({ serviceName: 'Логопед', date: '2026-12-05', startTime: '10:30' })
    ).toBe('Логопед · 05.12.2026 10:30')
    expect(bookingInvoiceDescription({ date: '2026-12-05', startTime: '10:30' })).toBe(
      'Запись · 05.12.2026 10:30'
    )
  })
})

describe('the hold', () => {
  const now = new Date('2026-12-01T10:00:00Z')

  it('lasts a day', () => {
    expect(HOLD_HOURS).toBe(24)
    expect(holdDeadline(now).toISOString()).toBe('2026-12-02T10:00:00.000Z')
  })

  const held = (over: Record<string, unknown> = {}) => ({
    status: 'pending' as const,
    paymentStatus: 'pending' as const,
    paymentDueAt: '2026-12-02T10:00:00.000Z',
    ...over,
  })

  it('runs out at the deadline, not before', () => {
    expect(isHoldExpired(held(), new Date('2026-12-02T09:59:59Z'))).toBe(false)
    expect(isHoldExpired(held(), new Date('2026-12-02T10:00:00Z'))).toBe(true)
    expect(isHoldExpired(held(), new Date('2026-12-05T00:00:00Z'))).toBe(true)
  })

  it('applies to a booking the specialist has already confirmed, too', () => {
    expect(isHoldExpired(held({ status: 'confirmed' }), new Date('2026-12-03T00:00:00Z'))).toBe(
      true
    )
  })

  it('never releases what is paid, already released, over, or was never charged', () => {
    const late = new Date('2026-12-09T00:00:00Z')
    expect(isHoldExpired(held({ paymentStatus: 'paid' }), late)).toBe(false)
    expect(isHoldExpired(held({ paymentStatus: 'released' }), late)).toBe(false)
    expect(isHoldExpired(held({ paymentStatus: null, paymentDueAt: null }), late)).toBe(false)
    for (const status of ['cancelled', 'completed', 'no_show'] as const) {
      expect(isHoldExpired(held({ status }), late)).toBe(false)
    }
  })

  it('does not trust a deadline it cannot read', () => {
    expect(isHoldExpired(held({ paymentDueAt: 'soon' }), new Date('2030-01-01T00:00:00Z'))).toBe(
      false
    )
  })
})
