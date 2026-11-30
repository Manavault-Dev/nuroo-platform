import { describe, it, expect } from 'vitest'
import {
  checkRefund,
  refundState,
  refundableLeft,
  refundedTotal,
  MAX_REFUNDS_PER_INVOICE,
  type Refund,
} from '../invoiceRefunds.js'

const refund = (amount: number, id = `r${amount}`): Refund => ({
  id,
  amount,
  reason: 'x',
  method: 'cash',
  at: new Date('2026-12-05T10:00:00Z'),
  byUid: 'admin1',
})
const paid = (refunds: Refund[] = [], amount = 5000) => ({ status: 'paid', amount, refunds })

describe('refund rules', () => {
  it('lets a paid invoice be refunded in part or in full', () => {
    expect(checkRefund(paid(), { amount: 1500, reason: ' Занятие отменено ' })).toEqual({
      ok: true,
      amount: 1500,
      reason: 'Занятие отменено',
    })
    expect(checkRefund(paid(), { amount: 5000, reason: 'Ошибка' }).ok).toBe(true)
  })

  it('refuses an invoice that was not paid', () => {
    for (const status of ['pending', 'overdue', 'canceled', 'failed', 'expired', 'upcoming']) {
      expect(checkRefund({ status, amount: 5000 }, { amount: 100, reason: 'x' })).toEqual({
        ok: false,
        code: 'NOT_PAID',
      })
    }
  })

  it('refuses nonsense amounts', () => {
    for (const amount of [0, -5, NaN, Infinity, '100', null, undefined]) {
      expect(checkRefund(paid(), { amount, reason: 'x' })).toEqual({
        ok: false,
        code: 'INVALID_AMOUNT',
      })
    }
    // a fraction of a tyiyn rounds to nothing
    expect(checkRefund(paid(), { amount: 0.001, reason: 'x' }).ok).toBe(false)
  })

  it('needs a reason, and not an essay', () => {
    expect(checkRefund(paid(), { amount: 100, reason: '   ' })).toMatchObject({
      code: 'REASON_REQUIRED',
    })
    expect(checkRefund(paid(), { amount: 100, reason: undefined })).toMatchObject({
      code: 'REASON_REQUIRED',
    })
    expect(checkRefund(paid(), { amount: 100, reason: 'x'.repeat(301) })).toMatchObject({
      code: 'REASON_REQUIRED',
    })
  })

  it('never lets the refunds add up to more than was paid', () => {
    const invoice = paid([refund(3000), refund(1500, 'r2')])
    expect(refundedTotal(invoice)).toBe(4500)
    expect(refundableLeft(invoice)).toBe(500)
    expect(checkRefund(invoice, { amount: 500.01, reason: 'x' })).toEqual({
      ok: false,
      code: 'EXCEEDS_PAID',
      left: 500,
    })
    expect(checkRefund(invoice, { amount: 500, reason: 'x' }).ok).toBe(true)
  })

  it('adds money without floating point drift', () => {
    const invoice = paid([refund(0.1), refund(0.2, 'r2')], 0.3)
    expect(refundedTotal(invoice)).toBe(0.3)
    expect(refundableLeft(invoice)).toBe(0)
  })

  it('stops a runaway number of refunds', () => {
    const many = Array.from({ length: MAX_REFUNDS_PER_INVOICE }, (_, i) => refund(1, `r${i}`))
    expect(checkRefund(paid(many, 5000), { amount: 1, reason: 'x' })).toMatchObject({
      code: 'TOO_MANY_REFUNDS',
    })
  })

  it('says how refunded an invoice is', () => {
    expect(refundState(paid())).toBe('none')
    expect(refundState(paid([refund(10)]))).toBe('partial')
    expect(refundState(paid([refund(5000)]))).toBe('full')
  })
})
