/**
 * Refunds, as a record. Nuroo never holds an organization's money, so a refund is made
 * where the money is: in the organization's Finik account, in cash, or by bank transfer.
 * What lives here is the organization's record of it, so the books agree with the bank.
 *
 * An invoice that was refunded stays "paid" (it was paid) and carries its refunds, newest
 * last. Several partial refunds are allowed while their sum stays within the amount paid.
 *
 * Pure (no database): the rules are unit-tested.
 */
export const REFUND_METHODS = ['provider_cabinet', 'cash', 'bank_transfer', 'other'] as const
export type RefundMethod = (typeof REFUND_METHODS)[number]
export const isRefundMethod = (v: unknown): v is RefundMethod =>
  typeof v === 'string' && (REFUND_METHODS as readonly string[]).includes(v)

/** More refunds than this on one invoice is a sign of a mistake, not of business. */
export const MAX_REFUNDS_PER_INVOICE = 20
export const MAX_REASON_LENGTH = 300
export const REQUEST_ID_RE = /^[A-Za-z0-9_-]{8,64}$/

export interface Refund {
  /** the id the client sent: sending the same one twice records one refund */
  id: string
  amount: number
  reason: string
  method: RefundMethod
  at: Date
  byUid: string
}

const round2 = (n: number) => Math.round(n * 100) / 100

export function refundedTotal(invoice: { refunds?: Refund[] }): number {
  return round2((invoice.refunds ?? []).reduce((sum, r) => sum + r.amount, 0))
}

/** What can still be given back. */
export function refundableLeft(invoice: { amount: number; refunds?: Refund[] }): number {
  return Math.max(0, round2(invoice.amount - refundedTotal(invoice)))
}

export type RefundCheck =
  | { ok: true; amount: number; reason: string }
  | {
      ok: false
      code: 'NOT_PAID' | 'INVALID_AMOUNT' | 'REASON_REQUIRED' | 'EXCEEDS_PAID' | 'TOO_MANY_REFUNDS'
      /** how much could still be refunded, for the message */
      left?: number
    }

export function checkRefund(
  invoice: { status: string; amount: number; refunds?: Refund[] },
  input: { amount: unknown; reason: unknown }
): RefundCheck {
  if (invoice.status !== 'paid') return { ok: false, code: 'NOT_PAID' }
  const amount = typeof input.amount === 'number' ? round2(input.amount) : NaN
  if (!Number.isFinite(amount) || amount <= 0) return { ok: false, code: 'INVALID_AMOUNT' }
  const reason = typeof input.reason === 'string' ? input.reason.trim() : ''
  if (!reason || reason.length > MAX_REASON_LENGTH) return { ok: false, code: 'REASON_REQUIRED' }
  if ((invoice.refunds?.length ?? 0) >= MAX_REFUNDS_PER_INVOICE) {
    return { ok: false, code: 'TOO_MANY_REFUNDS' }
  }
  const left = refundableLeft(invoice)
  if (amount > left) return { ok: false, code: 'EXCEEDS_PAID', left }
  return { ok: true, amount, reason }
}

/** How refunded an invoice is, for a label. */
export function refundState(invoice: {
  amount: number
  refunds?: Refund[]
}): 'none' | 'partial' | 'full' {
  const total = refundedTotal(invoice)
  if (total <= 0) return 'none'
  return total >= invoice.amount ? 'full' : 'partial'
}
