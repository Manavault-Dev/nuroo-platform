/**
 * Payments against an invoice: money that came in, however it came — through Finik, in cash,
 * by bank transfer, by card at the desk. An invoice is what a child owes for a month; a payment
 * is a piece of it paid. One invoice may have several payments (a part now, the rest later).
 *
 * Pure (no database), so the rules are tested on their own:
 *   - what may be paid, and how much;
 *   - what the invoice's status becomes after a payment, or after one is taken back;
 *   - what a legacy invoice (paid through Finik before payments were recorded one by one) counts as.
 *
 * Every payment is a row of its own in `organizations/{orgId}/payments`, so a report can ask
 * "what came in between these two days" with one range query, whatever the invoice looked like.
 */
import { isDay, todayInOrgTime } from './invoiceReport.js'
import type { InvoiceDoc } from './invoice.service.js'

/** How money arrived. Finik is recorded by the system; the others by a person at the organization. */
export const PAYMENT_METHODS = ['finik', 'cash', 'bank_transfer', 'card', 'other'] as const
export type PaymentMethod = (typeof PAYMENT_METHODS)[number]

/** What a person may record by hand. */
export const MANUAL_PAYMENT_METHODS = ['cash', 'bank_transfer', 'card', 'other'] as const
export type ManualPaymentMethod = (typeof MANUAL_PAYMENT_METHODS)[number]

/** Invoices a person may take payment for by hand: tuition and invoices made by hand. */
export const MANUALLY_PAYABLE_SOURCES = ['monthly_tuition', 'manual'] as const

/** Statuses that still owe something: the others are paid, or closed (canceled, failed, expired). */
const OWING = new Set(['pending', 'upcoming', 'overdue'])

const round2 = (n: number) => Math.round(n * 100) / 100

export interface LedgerPayment {
  id: string
  invoiceId: string
  childId: string
  parentId: string
  amount: number
  currency: string
  method: PaymentMethod
  /** the day the money came in, YYYY-MM-DD in the organization's time */
  date: string
  branchId: string | null
  note: string | null
  /** the person's uid, or "provider" for a payment the system recorded */
  recordedBy: string
  source: 'manual' | 'provider'
  transactionId: string | null
  voided: boolean
  voidedBy: string | null
  voidReason: string | null
  createdAt: string | null
}

type Stamp = Date | { toDate: () => Date } | null | undefined
const iso = (v: Stamp): string | null => {
  if (!v) return null
  const d = v instanceof Date ? v : v.toDate()
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

export function docToPayment(id: string, d: Record<string, unknown>): LedgerPayment {
  return {
    id,
    invoiceId: String(d.invoiceId ?? ''),
    childId: String(d.childId ?? ''),
    parentId: String(d.parentId ?? ''),
    amount: Number(d.amount ?? 0),
    currency: String(d.currency ?? 'KGS'),
    method: (PAYMENT_METHODS as readonly string[]).includes(String(d.method))
      ? (d.method as PaymentMethod)
      : 'other',
    date: isDay(d.date) ? d.date : '',
    branchId: (d.branchId as string | null | undefined) ?? null,
    note: (d.note as string | null | undefined) ?? null,
    recordedBy: String(d.recordedBy ?? ''),
    source: d.source === 'provider' ? 'provider' : 'manual',
    transactionId: (d.transactionId as string | null | undefined) ?? null,
    voided: d.voided === true,
    voidedBy: (d.voidedBy as string | null | undefined) ?? null,
    voidReason: (d.voidReason as string | null | undefined) ?? null,
    createdAt: iso(d.createdAt as Stamp),
  }
}

/** What has been paid on an invoice. Invoices paid before payments were recorded count in full. */
export function paidAmountOf(
  invoice: Pick<InvoiceDoc, 'status' | 'amount'> & { paidAmount?: number }
): number {
  if (typeof invoice.paidAmount === 'number') return round2(invoice.paidAmount)
  return invoice.status === 'paid' ? invoice.amount : 0
}

/** What is still owed on an invoice. */
export const remainingOf = (
  invoice: Pick<InvoiceDoc, 'status' | 'amount'> & { paidAmount?: number }
): number => Math.max(0, round2(invoice.amount - paidAmountOf(invoice)))

export type PaymentRefusal =
  | 'NOT_OWED' // paid in full, canceled, failed or expired
  | 'SOURCE_NOT_SUPPORTED' // a booking, course or ticket: paid online, which confirms what it is for
  | 'EXCEEDS_REMAINING'

export type PaymentCheck =
  | { ok: true; amount: number; remaining: number }
  | { ok: false; code: PaymentRefusal; remaining: number }

/** May this much be recorded against this invoice? Over-paying is refused, not turned into credit. */
export function checkPayment(
  invoice: Pick<InvoiceDoc, 'status' | 'amount' | 'sourceType'> & { paidAmount?: number },
  amount: number
): PaymentCheck {
  const remaining = remainingOf(invoice)
  if (!OWING.has(invoice.status) || remaining <= 0)
    return { ok: false, code: 'NOT_OWED', remaining }
  if (!(MANUALLY_PAYABLE_SOURCES as readonly string[]).includes(invoice.sourceType)) {
    return { ok: false, code: 'SOURCE_NOT_SUPPORTED', remaining }
  }
  if (round2(amount) > remaining) return { ok: false, code: 'EXCEEDS_REMAINING', remaining }
  return { ok: true, amount: round2(amount), remaining }
}

export interface InvoiceAfterPayment {
  paidAmount: number
  status: InvoiceDoc['status']
  /** the day the invoice became fully paid; null while it is not */
  paidDay: string | null
}

/** The invoice after `amount` more was paid on `date`: paid in full the moment nothing is left. */
export function afterPayment(
  invoice: Pick<InvoiceDoc, 'status' | 'amount'> & { paidAmount?: number },
  amount: number,
  date: string
): InvoiceAfterPayment {
  const paidAmount = round2(paidAmountOf(invoice) + amount)
  return paidAmount >= invoice.amount
    ? { paidAmount: invoice.amount, status: 'paid', paidDay: date }
    : { paidAmount, status: invoice.status, paidDay: null }
}

/** The invoice after a payment of `amount` was taken back: owing again, overdue if its day passed. */
export function afterVoid(
  invoice: Pick<InvoiceDoc, 'status' | 'amount' | 'dueDate'> & { paidAmount?: number },
  amount: number,
  today: string
): InvoiceAfterPayment {
  const paidAmount = Math.max(0, round2(paidAmountOf(invoice) - amount))
  if (paidAmount >= invoice.amount)
    return { paidAmount: invoice.amount, status: 'paid', paidDay: null }
  const status =
    invoice.status === 'paid'
      ? invoice.dueDate && invoice.dueDate < today
        ? 'overdue'
        : 'pending'
      : invoice.status
  return { paidAmount, status, paidDay: null }
}

/**
 * Where an invoice stands for a person reading the list: paid; overdue (its day has passed and
 * something is still owed, even if a part was paid); partly paid (a part is paid, its day has not
 * come); waiting; or closed.
 */
export type PaymentState = 'paid' | 'partial' | 'overdue' | 'pending' | 'closed'

export function paymentStateOf(
  invoice: Pick<InvoiceDoc, 'status' | 'amount' | 'dueDate'> & { paidAmount?: number },
  today: string
): PaymentState {
  if (invoice.status === 'paid') return 'paid'
  if (!OWING.has(invoice.status)) return 'closed'
  const late = invoice.status === 'overdue' || (!!invoice.dueDate && invoice.dueDate < today)
  if (late) return 'overdue'
  return paidAmountOf(invoice) > 0 ? 'partial' : 'pending'
}

/**
 * The ledger row for money Finik reported: the whole invoice, on the day it arrived. Its id is
 * fixed per invoice, so a repeated report writes the same row instead of a second one.
 */
export const providerPaymentId = (invoiceId: string) => `provider_${invoiceId}`

export function providerPaymentData(
  invoice: Pick<InvoiceDoc, 'id' | 'childId' | 'parentId' | 'amount' | 'currency' | 'branchId'>,
  paidAt: Date,
  transactionId?: string | null
): Record<string, unknown> {
  return {
    invoiceId: invoice.id,
    childId: invoice.childId,
    parentId: invoice.parentId,
    amount: invoice.amount,
    currency: invoice.currency,
    method: 'finik',
    date: todayInOrgTime(paidAt),
    branchId: invoice.branchId ?? null,
    note: null,
    recordedBy: 'provider',
    source: 'provider',
    transactionId: transactionId ?? null,
    voided: false,
    voidedBy: null,
    voidReason: null,
    createdAt: new Date(),
  }
}
