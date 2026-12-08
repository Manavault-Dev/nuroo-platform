/**
 * Taking a payment against an invoice, and taking it back. Each is one transaction over the
 * invoice and the payment, so two clicks at once cannot record the same money twice, and the
 * invoice's total never disagrees with the payments behind it.
 */
import type { Firestore } from 'firebase-admin/firestore'
import { docToInvoice, type InvoiceDoc } from './invoice.service.js'
import { recordInvoiceEvent } from './invoiceEvents.js'
import {
  afterPayment,
  afterVoid,
  checkPayment,
  docToPayment,
  type LedgerPayment,
  type ManualPaymentMethod,
  type PaymentRefusal,
} from './invoicePayments.js'
import { periodBounds } from './invoiceReport.js'

export const PAYMENTS = (orgId: string) => `organizations/${orgId}/payments`
const INVOICE = (orgId: string, invoiceId: string) => `organizations/${orgId}/invoices/${invoiceId}`

const NOON = 12 * 60 * 60 * 1000

/** A day as a moment: noon in the organization's time, so it reads as that day anywhere. */
export const dayToDate = (day: string): Date =>
  new Date(periodBounds(day, day).start.getTime() + NOON)

export type RecordResult =
  | { ok: true; payment: LedgerPayment; invoice: InvoiceDoc }
  | { ok: false; code: 'NOT_FOUND' | PaymentRefusal; remaining: number }

export interface RecordInput {
  amount: number
  method: ManualPaymentMethod
  /** the day the money came in, YYYY-MM-DD */
  date: string
  note: string | null
}

/** Record money received for an invoice: a part of it, or the rest. */
export async function recordManualPayment(
  db: Firestore,
  orgId: string,
  invoiceId: string,
  input: RecordInput,
  actorUid: string
): Promise<RecordResult> {
  const invoiceRef = db.doc(INVOICE(orgId, invoiceId))
  const paymentRef = db.collection(PAYMENTS(orgId)).doc()
  // declared by a cast: it is changed inside the transaction, which TypeScript cannot see
  let outcome = { ok: false, code: 'NOT_FOUND', remaining: 0 } as RecordResult
  let statusBefore = ''

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(invoiceRef)
    if (!snap.exists) return
    const invoice = docToInvoice(snap)
    if (invoice.orgId !== orgId) return

    const check = checkPayment(invoice, input.amount)
    if (check.ok === false) {
      outcome = { ok: false, code: check.code, remaining: check.remaining }
      return
    }
    const after = afterPayment(invoice, check.amount, input.date)
    const now = new Date()
    const data = {
      invoiceId,
      childId: invoice.childId,
      parentId: invoice.parentId,
      amount: check.amount,
      currency: invoice.currency,
      method: input.method,
      date: input.date,
      branchId: invoice.branchId ?? null,
      note: input.note,
      recordedBy: actorUid,
      source: 'manual',
      transactionId: null,
      voided: false,
      voidedBy: null,
      voidReason: null,
      createdAt: now,
    }
    tx.set(paymentRef, data)
    tx.set(
      invoiceRef,
      {
        paidAmount: after.paidAmount,
        ledger: true,
        status: after.status,
        ...(after.paidDay ? { paidAt: dayToDate(after.paidDay) } : {}),
        updatedAt: now,
      },
      { merge: true }
    )
    statusBefore = invoice.status
    outcome = {
      ok: true,
      payment: docToPayment(paymentRef.id, data),
      invoice: {
        ...invoice,
        paidAmount: after.paidAmount,
        ledger: true,
        status: after.status,
        paidAt: after.paidDay ? dayToDate(after.paidDay) : invoice.paidAt,
        updatedAt: now,
      },
    }
  })

  if (outcome.ok) {
    await recordInvoiceEvent(db, orgId, invoiceId, {
      type: 'payment_recorded',
      cause: 'staff_payment',
      actorRole: 'staff',
      actorId: actorUid,
      from: statusBefore,
      to: outcome.invoice.status,
      amount: outcome.payment.amount,
      note: input.note ? `${input.method}: ${input.note}` : input.method,
    })
  }
  return outcome
}

export type VoidResult =
  | { ok: true; payment: LedgerPayment; invoice: InvoiceDoc }
  | {
      ok: false
      code: 'NOT_FOUND' | 'NOT_MANUAL' | 'ALREADY_VOIDED' | 'HAS_REFUNDS'
    }

/**
 * Take back a payment recorded by hand (a mistake: the wrong child, the wrong amount). The
 * payment stays in the history, marked as taken back with who did it and why. A payment that
 * came through Finik is not taken back here: that money is returned with a refund.
 */
export async function voidManualPayment(
  db: Firestore,
  orgId: string,
  paymentId: string,
  reason: string,
  actorUid: string,
  today: string
): Promise<VoidResult> {
  const paymentRef = db.doc(`${PAYMENTS(orgId)}/${paymentId}`)
  let outcome = { ok: false, code: 'NOT_FOUND' } as VoidResult
  let invoiceId = ''
  let statusBefore = ''

  await db.runTransaction(async (tx) => {
    const paymentSnap = await tx.get(paymentRef)
    if (!paymentSnap.exists) return
    const payment = docToPayment(paymentId, paymentSnap.data() ?? {})
    if (payment.source !== 'manual') {
      outcome = { ok: false, code: 'NOT_MANUAL' }
      return
    }
    if (payment.voided) {
      outcome = { ok: false, code: 'ALREADY_VOIDED' }
      return
    }
    const invoiceRef = db.doc(INVOICE(orgId, payment.invoiceId))
    const invoiceSnap = await tx.get(invoiceRef)
    if (!invoiceSnap.exists) return
    const invoice = docToInvoice(invoiceSnap)
    // Money already given back was counted against these payments; it is the refund's to undo.
    if ((invoice.refunds ?? []).length > 0) {
      outcome = { ok: false, code: 'HAS_REFUNDS' }
      return
    }

    const after = afterVoid(invoice, payment.amount, today)
    const now = new Date()
    tx.set(
      paymentRef,
      { voided: true, voidedBy: actorUid, voidedAt: now, voidReason: reason },
      { merge: true }
    )
    tx.set(
      invoiceRef,
      {
        paidAmount: after.paidAmount,
        status: after.status,
        // it is no longer paid in full
        ...(invoice.status === 'paid' && after.status !== 'paid' ? { paidAt: null } : {}),
        updatedAt: now,
      },
      { merge: true }
    )
    invoiceId = payment.invoiceId
    statusBefore = invoice.status
    outcome = {
      ok: true,
      payment: { ...payment, voided: true, voidedBy: actorUid, voidReason: reason },
      invoice: {
        ...invoice,
        paidAmount: after.paidAmount,
        status: after.status,
        paidAt: after.status === 'paid' ? invoice.paidAt : undefined,
        updatedAt: now,
      },
    }
  })

  if (outcome.ok) {
    await recordInvoiceEvent(db, orgId, invoiceId, {
      type: 'payment_voided',
      cause: 'staff_payment',
      actorRole: 'staff',
      actorId: actorUid,
      from: statusBefore,
      to: outcome.invoice.status,
      amount: outcome.payment.amount,
      note: reason,
    })
  }
  return outcome
}

/** Every payment recorded for an invoice, those taken back included, oldest first. */
export async function listInvoicePayments(
  db: Firestore,
  orgId: string,
  invoiceId: string
): Promise<LedgerPayment[]> {
  const snap = await db.collection(PAYMENTS(orgId)).where('invoiceId', '==', invoiceId).get()
  return snap.docs
    .map((d) => docToPayment(d.id, d.data()))
    .sort(
      (a, b) => a.date.localeCompare(b.date) || (a.createdAt ?? '').localeCompare(b.createdAt ?? '')
    )
}
