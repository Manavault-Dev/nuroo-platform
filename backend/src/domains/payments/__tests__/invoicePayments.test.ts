import { describe, it, expect } from 'vitest'
import type { InvoiceDoc } from '../invoice.service.js'
import {
  afterPayment,
  afterVoid,
  checkPayment,
  docToPayment,
  paidAmountOf,
  paymentStateOf,
  remainingOf,
} from '../invoicePayments.js'

const inv = (over: Record<string, unknown> = {}) =>
  ({
    amount: 10000,
    status: 'pending',
    sourceType: 'monthly_tuition',
    dueDate: '2026-12-10',
    ...over,
  }) as Pick<InvoiceDoc, 'status' | 'amount' | 'sourceType' | 'dueDate'> & { paidAmount?: number }

describe('what has been paid on an invoice', () => {
  it('is what the payments add up to', () => {
    expect(paidAmountOf(inv({ paidAmount: 2500.5 }))).toBe(2500.5)
    expect(remainingOf(inv({ paidAmount: 2500.5 }))).toBe(7499.5)
  })

  it('counts an invoice paid before payments were recorded in full', () => {
    expect(paidAmountOf(inv({ status: 'paid' }))).toBe(10000)
    expect(remainingOf(inv({ status: 'paid' }))).toBe(0)
  })

  it('is nothing for an invoice nobody paid', () => {
    expect(paidAmountOf(inv())).toBe(0)
    expect(remainingOf(inv())).toBe(10000)
  })
})

describe('which payments may be recorded', () => {
  it('takes any amount up to what is owed', () => {
    expect(checkPayment(inv(), 4000)).toEqual({ ok: true, amount: 4000, remaining: 10000 })
    expect(checkPayment(inv({ paidAmount: 4000 }), 6000)).toEqual({
      ok: true,
      amount: 6000,
      remaining: 6000,
    })
  })

  it('refuses more than is owed, and says how much is', () => {
    expect(checkPayment(inv({ paidAmount: 4000 }), 6000.01)).toEqual({
      ok: false,
      code: 'EXCEEDS_REMAINING',
      remaining: 6000,
    })
  })

  it.each(['paid', 'canceled', 'failed', 'expired'])('refuses an invoice that is %s', (status) => {
    expect(checkPayment(inv({ status }), 100)).toMatchObject({ ok: false, code: 'NOT_OWED' })
  })

  it.each(['pending', 'upcoming', 'overdue'])(
    'takes payment for an invoice that is %s',
    (status) => {
      expect(checkPayment(inv({ status }), 100).ok).toBe(true)
    }
  )

  it('refuses a booking, course or ticket: those are paid online, which confirms them', () => {
    for (const sourceType of ['booking', 'course', 'event_ticket']) {
      expect(checkPayment(inv({ sourceType }), 100)).toMatchObject({
        ok: false,
        code: 'SOURCE_NOT_SUPPORTED',
      })
    }
  })

  it('takes payment for tuition and for invoices made by hand', () => {
    expect(checkPayment(inv({ sourceType: 'manual' }), 100).ok).toBe(true)
    expect(checkPayment(inv({ sourceType: 'monthly_tuition' }), 100).ok).toBe(true)
  })

  it('rounds to tyiyn', () => {
    const check = checkPayment(inv(), 100.004)
    expect(check.ok && check.amount).toBe(100)
  })
})

describe('the invoice after a payment', () => {
  it('stays open while something is owed', () => {
    expect(afterPayment(inv(), 4000, '2026-12-03')).toEqual({
      paidAmount: 4000,
      status: 'pending',
      paidDay: null,
    })
  })

  it('keeps its overdue status through a part payment', () => {
    expect(afterPayment(inv({ status: 'overdue' }), 4000, '2026-12-03').status).toBe('overdue')
  })

  it('is paid, on that day, the moment nothing is left', () => {
    expect(afterPayment(inv({ paidAmount: 4000 }), 6000, '2026-12-05')).toEqual({
      paidAmount: 10000,
      status: 'paid',
      paidDay: '2026-12-05',
    })
  })

  it('adds money without float drift', () => {
    const first = afterPayment(inv({ amount: 0.3 }), 0.1, '2026-12-01')
    const second = afterPayment(
      { ...inv({ amount: 0.3 }), paidAmount: first.paidAmount },
      0.2,
      '2026-12-02'
    )
    expect(second.status).toBe('paid')
  })
})

describe('the invoice after a payment is taken back', () => {
  it('goes back to owing: waiting before its day, overdue after', () => {
    const full = inv({ status: 'paid', paidAmount: 10000 })
    expect(afterVoid(full, 10000, '2026-12-05')).toEqual({
      paidAmount: 0,
      status: 'pending',
      paidDay: null,
    })
    expect(afterVoid(full, 10000, '2026-12-20').status).toBe('overdue')
  })

  it('keeps what else was paid', () => {
    const full = inv({ status: 'paid', paidAmount: 10000 })
    expect(afterVoid(full, 6000, '2026-12-05').paidAmount).toBe(4000)
  })

  it('does not touch the status of an invoice that was open anyway', () => {
    expect(afterVoid(inv({ status: 'overdue', paidAmount: 3000 }), 3000, '2026-12-05')).toEqual({
      paidAmount: 0,
      status: 'overdue',
      paidDay: null,
    })
  })

  it('never goes below zero', () => {
    expect(afterVoid(inv({ paidAmount: 100 }), 500, '2026-12-05').paidAmount).toBe(0)
  })
})

describe('how an invoice reads in the list', () => {
  const today = '2026-12-05'

  it.each([
    [{ status: 'paid' }, 'paid'],
    [{ status: 'canceled' }, 'closed'],
    [{ status: 'expired' }, 'closed'],
    [{ status: 'pending', dueDate: '2026-12-20' }, 'pending'],
    [{ status: 'pending', dueDate: '2026-12-20', paidAmount: 3000 }, 'partial'],
    [{ status: 'pending', dueDate: '2026-12-04' }, 'overdue'],
    [{ status: 'overdue', dueDate: '2026-12-20' }, 'overdue'],
  ])('%j is %s', (over, expected) => {
    expect(paymentStateOf(inv(over), today)).toBe(expected)
  })

  it('is overdue, not partial, when a part was paid but the day has passed', () => {
    expect(paymentStateOf(inv({ dueDate: '2026-12-01', paidAmount: 3000 }), today)).toBe('overdue')
  })

  it('does not call the day itself overdue', () => {
    expect(paymentStateOf(inv({ dueDate: today }), today)).toBe('pending')
  })
})

describe('a stored payment', () => {
  it('is read into the shape the API returns', () => {
    const payment = docToPayment('p1', {
      invoiceId: 'i1',
      childId: 'c1',
      amount: 4000,
      method: 'cash',
      date: '2026-12-03',
      source: 'manual',
      recordedBy: 'u1',
      createdAt: new Date('2026-12-03T06:00:00Z'),
    })
    expect(payment).toMatchObject({
      id: 'p1',
      amount: 4000,
      method: 'cash',
      date: '2026-12-03',
      voided: false,
      note: null,
      createdAt: '2026-12-03T06:00:00.000Z',
    })
  })

  it('treats an unknown method as other, and a bad date as empty', () => {
    const payment = docToPayment('p2', { method: 'bitcoin', date: 'soon' })
    expect(payment.method).toBe('other')
    expect(payment.date).toBe('')
  })
})
