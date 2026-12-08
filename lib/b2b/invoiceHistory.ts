/**
 * How an entry in an invoice's history reads. Pure: the words come from the messages,
 * this only decides which ones and with what values.
 */
import type { InvoiceEvent, InvoiceSourceType } from './api'

export interface EventText {
  /** key under `b2b.pages.finance.history` */
  title: string
  values: Record<string, string | number>
  /** the key under `history.statuses` for a "from → to" line, when there is one */
  tone: 'good' | 'bad' | 'neutral'
}

const GOOD = new Set(['paid'])
const BAD = new Set(['failed', 'expired', 'canceled', 'overdue'])

export function describeInvoiceEvent(event: InvoiceEvent): EventText {
  const values: Record<string, string | number> = {
    from: event.from ?? '',
    to: event.to ?? '',
    amount: event.amount ?? 0,
  }
  if (event.type === 'created') {
    return {
      title:
        event.cause === 'booking_checkout'
          ? 'createdByBooking'
          : event.cause === 'monthly_generation'
            ? 'createdBySystem'
            : 'createdByStaff',
      values,
      tone: 'neutral',
    }
  }
  if (event.type === 'reminder_sent') {
    return {
      title: 'reminderSent',
      values: { ...values, stage: event.note ?? '' },
      tone: 'neutral',
    }
  }
  if (event.type === 'refunded') {
    // the note is "<method>: <reason>"
    const note = event.note ?? ''
    const split = note.indexOf(': ')
    return {
      title: 'refunded',
      values: {
        ...values,
        method: split > 0 ? note.slice(0, split) : '',
        reason: split > 0 ? note.slice(split + 2) : note,
      },
      tone: 'neutral',
    }
  }
  if (event.type === 'payment_recorded') {
    // the note is "<method>" or "<method>: <note>"
    const note = event.note ?? ''
    const split = note.indexOf(': ')
    const method = split > 0 ? note.slice(0, split) : note
    const text = split > 0 ? note.slice(split + 2) : ''
    return {
      title: text ? 'paymentRecordedNote' : 'paymentRecorded',
      values: { ...values, method, reason: text },
      tone: event.to === 'paid' ? 'good' : 'neutral',
    }
  }
  if (event.type === 'payment_voided') {
    return { title: 'paymentVoided', values: { ...values, reason: event.note ?? '' }, tone: 'bad' }
  }
  if (event.type === 'status_changed' && event.cause === 'staff_payment') {
    // an amount changed by hand: from and to are amounts here, not statuses
    const note = event.note ?? ''
    const split = note.indexOf(': ')
    return {
      title: split > 0 ? 'amountChangedNote' : 'amountChanged',
      values: { ...values, reason: split > 0 ? note.slice(split + 2) : '' },
      tone: 'neutral',
    }
  }
  if (event.type === 'ignored') {
    return { title: 'ignoredAfterPaid', values, tone: 'neutral' }
  }
  const title =
    event.cause === 'reconciliation'
      ? event.to === 'paid'
        ? 'paidFoundByCheck'
        : 'reportedByCheck'
      : event.cause === 'provider_webhook'
        ? event.to === 'paid'
          ? 'paidByProvider'
          : 'reportedByProvider'
        : event.cause === 'staff_cancel'
          ? 'canceledByStaff'
          : event.cause === 'overdue_check'
            ? 'markedOverdue'
            : 'issuedBySchedule'
  return {
    title,
    values,
    tone: GOOD.has(event.to ?? '') ? 'good' : BAD.has(event.to ?? '') ? 'bad' : 'neutral',
  }
}

const SOURCE_KEYS: Record<InvoiceSourceType, string> = {
  monthly_tuition: 'sourceMonthly',
  booking: 'sourceBooking',
  course: 'sourceCourse',
  event_ticket: 'sourceEvent',
  manual: 'sourceManual',
}

/** The message key for what an invoice is for. Older invoices without the field are monthly or manual. */
export function sourceLabelKey(invoice: {
  sourceType?: InvoiceSourceType
  billingProfileId?: string
}): string {
  const source: InvoiceSourceType =
    invoice.sourceType ?? (invoice.billingProfileId ? 'monthly_tuition' : 'manual')
  return SOURCE_KEYS[source]
}
