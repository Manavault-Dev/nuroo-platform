/**
 * Small rules for the refund form and the invoice list. Pure: the words come from the
 * messages. The server checks everything again; this only keeps the form honest.
 */
import type { Invoice, RefundMethod } from './api'

const round2 = (n: number) => Math.round(n * 100) / 100

export const REFUND_METHODS: RefundMethod[] = ['provider_cabinet', 'cash', 'bank_transfer', 'other']

export function refundedTotal(invoice: Pick<Invoice, 'refunds'>): number {
  return round2((invoice.refunds ?? []).reduce((sum, r) => sum + r.amount, 0))
}

export function refundableLeft(invoice: Pick<Invoice, 'amount' | 'refunds'>): number {
  return Math.max(0, round2(invoice.amount - refundedTotal(invoice)))
}

/** Only a paid invoice with something left can be refunded. */
export function canRefund(invoice: Pick<Invoice, 'status' | 'amount' | 'refunds'>): boolean {
  return invoice.status === 'paid' && refundableLeft(invoice) > 0
}

export function refundState(
  invoice: Pick<Invoice, 'amount' | 'refunds'>
): 'none' | 'partial' | 'full' {
  const total = refundedTotal(invoice)
  if (total <= 0) return 'none'
  return total >= invoice.amount ? 'full' : 'partial'
}

/**
 * What a person typed as an amount: "1 500", "1500,50", "1500.5" are all fine. Anything
 * else (letters, two separators, a minus) is not an amount, and gives null.
 */
export function parseAmount(text: string): number | null {
  const cleaned = text.replace(/[\s ]/g, '').replace(',', '.')
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null
  const value = Number(cleaned)
  return value > 0 ? value : null
}

export type RefundFormProblem = 'amount' | 'tooMuch' | 'reason' | null

export function checkRefundForm(
  invoice: Pick<Invoice, 'amount' | 'refunds'>,
  input: { amount: string; reason: string }
): RefundFormProblem {
  const amount = parseAmount(input.amount)
  if (amount === null) return 'amount'
  if (amount > refundableLeft(invoice)) return 'tooMuch'
  if (!input.reason.trim() || input.reason.trim().length > 300) return 'reason'
  return null
}
