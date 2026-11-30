/**
 * Paying for a booking through Finik.
 *
 * A booking with a price, at an organization that has Finik connected, is held for a day
 * while the parent pays. When the day passes unpaid, the booking is canceled and the slot
 * goes back to the schedule. A free booking, or one at an organization without Finik,
 * works exactly as before.
 *
 * Pure (no database): the rules are unit-tested.
 */
import type { BookingDoc } from './types.js'

/** How long a slot is held while the parent pays. */
export const HOLD_HOURS = 24

export type BookingPaymentStatus =
  /** waiting for the parent to pay; the slot is held until `paymentDueAt` */
  | 'pending'
  | 'paid'
  /** the hold ran out, or the booking was canceled, before it was paid */
  | 'released'

export interface BookingPaymentFields {
  /** the invoice the parent pays; absent when nothing is charged */
  invoiceId?: string | null
  paymentStatus?: BookingPaymentStatus | null
  /** ISO time: the slot is held until then */
  paymentDueAt?: string | null
  /** what is charged, in KGS */
  price?: number | null
  paidAt?: string | null
}

export function holdDeadline(now: Date): Date {
  return new Date(now.getTime() + HOLD_HOURS * 3_600_000)
}

/** Is anything charged for this booking? Only a real price at an organization that can be paid. */
export function bookingNeedsPayment(input: {
  price: unknown
  providerConnected: boolean
}): boolean {
  const price = typeof input.price === 'number' ? input.price : NaN
  return input.providerConnected && Number.isFinite(price) && price > 0
}

/** The text on the invoice and in the parent's list of invoices. */
export function bookingInvoiceDescription(input: {
  serviceName?: string | null
  specialistName?: string | null
  date: string
  startTime: string
}): string {
  const what = input.serviceName || input.specialistName || 'Запись'
  const [y, m, d] = input.date.split('-')
  return `${what} · ${d}.${m}.${y} ${input.startTime}`
}

type Held = Pick<BookingDoc, 'status'> & BookingPaymentFields

/** A booking still waiting for money whose day has run out: time to let the slot go. */
export function isHoldExpired(booking: Held, now: Date): boolean {
  if (booking.paymentStatus !== 'pending' || !booking.paymentDueAt) return false
  if (booking.status !== 'pending' && booking.status !== 'confirmed') return false
  const due = Date.parse(booking.paymentDueAt)
  return Number.isFinite(due) && due <= now.getTime()
}
