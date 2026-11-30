import { describe, it, expect } from 'vitest'
import type { InvoiceEvent } from '@/lib/b2b/api'
import { describeInvoiceEvent, sourceLabelKey } from '@/lib/b2b/invoiceHistory'

const event = (over: Partial<InvoiceEvent>): InvoiceEvent => ({
  id: 'e1',
  type: 'status_changed',
  cause: 'provider_webhook',
  actorRole: 'provider',
  actorId: null,
  from: 'pending',
  to: 'paid',
  transactionId: 'txn1',
  amount: null,
  sourceType: null,
  note: null,
  at: '2026-12-01T10:00:00Z',
  ...over,
})

describe('how a history entry reads', () => {
  it('a payment confirmed by the provider is a good one', () => {
    expect(describeInvoiceEvent(event({}))).toMatchObject({ title: 'paidByProvider', tone: 'good' })
  })

  it('a payment found by our own check is told apart from a webhook one', () => {
    expect(describeInvoiceEvent(event({ cause: 'reconciliation' }))).toMatchObject({
      title: 'paidFoundByCheck',
      tone: 'good',
    })
    expect(describeInvoiceEvent(event({ cause: 'reconciliation', to: 'expired' }))).toMatchObject({
      title: 'reportedByCheck',
    })
  })

  it('an invoice made when a parent booked says so', () => {
    expect(
      describeInvoiceEvent(
        event({
          type: 'created',
          cause: 'booking_checkout',
          actorRole: 'system',
          from: null,
          to: 'pending',
          amount: 1500,
        })
      )
    ).toMatchObject({ title: 'createdByBooking' })
  })

  it('a refund shows its amount and the reason the organization gave', () => {
    expect(
      describeInvoiceEvent(
        event({
          type: 'refunded',
          cause: 'staff_refund',
          amount: 1500,
          note: 'cash: Занятие отменено: болезнь',
        })
      )
    ).toMatchObject({
      title: 'refunded',
      values: { amount: 1500, method: 'cash', reason: 'Занятие отменено: болезнь' },
    })
  })

  it('other news from the provider is neutral, or bad when it is a failure', () => {
    expect(describeInvoiceEvent(event({ to: 'pending' }))).toMatchObject({
      title: 'reportedByProvider',
      tone: 'neutral',
    })
    expect(describeInvoiceEvent(event({ to: 'failed' }))).toMatchObject({ tone: 'bad' })
  })

  it('tells who created an invoice: a person, or the monthly schedule', () => {
    expect(
      describeInvoiceEvent(event({ type: 'created', cause: 'manual', amount: 5000 }))
    ).toMatchObject({ title: 'createdByStaff', values: { amount: 5000 } })
    expect(
      describeInvoiceEvent(event({ type: 'created', cause: 'monthly_generation' }))
    ).toMatchObject({ title: 'createdBySystem' })
  })

  it('says when a person canceled and when the daily check found it overdue', () => {
    expect(describeInvoiceEvent(event({ cause: 'staff_cancel', to: 'canceled' }))).toMatchObject({
      title: 'canceledByStaff',
      tone: 'bad',
    })
    expect(describeInvoiceEvent(event({ cause: 'overdue_check', to: 'overdue' }))).toMatchObject({
      title: 'markedOverdue',
      tone: 'bad',
    })
  })

  it('keeps an ignored late update visible, as neutral news', () => {
    expect(
      describeInvoiceEvent(event({ type: 'ignored', from: 'paid', to: 'failed' }))
    ).toMatchObject({ title: 'ignoredAfterPaid', tone: 'neutral', values: { to: 'failed' } })
  })
})

describe('what an invoice is for, in words', () => {
  it('uses the stored source', () => {
    expect(sourceLabelKey({ sourceType: 'course' })).toBe('sourceCourse')
    expect(sourceLabelKey({ sourceType: 'event_ticket' })).toBe('sourceEvent')
    expect(sourceLabelKey({ sourceType: 'booking' })).toBe('sourceBooking')
  })

  it('reads older invoices by what they carry', () => {
    expect(sourceLabelKey({ billingProfileId: 'bp1' })).toBe('sourceMonthly')
    expect(sourceLabelKey({})).toBe('sourceManual')
  })
})

describe('reminders in the history', () => {
  it('says which reminder went to the parent', () => {
    const text = describeInvoiceEvent(
      event({
        type: 'reminder_sent',
        cause: 'reminder_schedule',
        actorRole: 'system',
        from: null,
        to: null,
        note: 'before_3',
      })
    )
    expect(text).toMatchObject({
      title: 'reminderSent',
      tone: 'neutral',
      values: { stage: 'before_3' },
    })
  })
})
