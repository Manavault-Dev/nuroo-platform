import { describe, it, expect } from 'vitest'
import {
  canRefund,
  checkRefundForm,
  parseAmount,
  refundState,
  refundableLeft,
  refundedTotal,
} from '@/lib/b2b/refunds'

const refund = (amount: number, id = `r${amount}`) => ({
  id,
  amount,
  method: 'cash' as const,
  at: '2026-12-05T10:00:00Z',
})

describe('amount as typed', () => {
  it('reads spaces, a comma or a point', () => {
    expect(parseAmount('1500')).toBe(1500)
    expect(parseAmount('1 500')).toBe(1500)
    expect(parseAmount('1 500,50')).toBe(1500.5)
    expect(parseAmount('1500.5')).toBe(1500.5)
  })

  it('refuses what is not an amount', () => {
    for (const text of ['', ' ', 'abc', '-5', '0', '0,00', '1,2,3', '12.345', '1e3', '1500 сом']) {
      expect(parseAmount(text)).toBeNull()
    }
  })
})

describe('what can still be refunded', () => {
  const paid = (refunds: ReturnType<typeof refund>[] = [], amount = 5000) => ({
    status: 'paid' as const,
    amount,
    refunds,
  })

  it('counts refunds without drift and says how much is left', () => {
    const invoice = paid([refund(0.1), refund(0.2, 'r2')], 0.3)
    expect(refundedTotal(invoice)).toBe(0.3)
    expect(refundableLeft(invoice)).toBe(0)
    expect(canRefund(invoice)).toBe(false)
  })

  it('offers a refund only for a paid invoice with something left', () => {
    expect(canRefund(paid())).toBe(true)
    expect(canRefund(paid([refund(4000)]))).toBe(true)
    expect(canRefund(paid([refund(5000)]))).toBe(false)
    expect(canRefund({ status: 'pending' as never, amount: 5000, refunds: [] })).toBe(false)
  })

  it('knows an invoice with no refunds list (older ones)', () => {
    expect(refundedTotal({})).toBe(0)
    expect(refundState({ amount: 100 })).toBe('none')
  })

  it('says how refunded it is', () => {
    expect(refundState(paid())).toBe('none')
    expect(refundState(paid([refund(10)]))).toBe('partial')
    expect(refundState(paid([refund(5000)]))).toBe('full')
  })
})

describe('the refund form', () => {
  const invoice = { amount: 5000, refunds: [refund(1000)] }

  it('is fine with an amount within what is left and a reason', () => {
    expect(checkRefundForm(invoice, { amount: '4 000', reason: 'Занятие отменено' })).toBeNull()
  })

  it('names the first thing that is wrong', () => {
    expect(checkRefundForm(invoice, { amount: 'много', reason: 'x' })).toBe('amount')
    expect(checkRefundForm(invoice, { amount: '4000,01', reason: 'x' })).toBe('tooMuch')
    expect(checkRefundForm(invoice, { amount: '100', reason: '  ' })).toBe('reason')
    expect(checkRefundForm(invoice, { amount: '100', reason: 'x'.repeat(301) })).toBe('reason')
  })
})
