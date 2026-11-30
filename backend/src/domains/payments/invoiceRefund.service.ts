import type { Firestore } from 'firebase-admin/firestore'
import { docToInvoice, InvoiceNotFoundError, type InvoiceDoc } from './invoice.service.js'
import { recordInvoiceEvent } from './invoiceEvents.js'
import { checkRefund, type Refund, type RefundCheck, type RefundMethod } from './invoiceRefunds.js'

export class RefundRejectedError extends Error {
  constructor(
    readonly code: Exclude<RefundCheck, { ok: true }>['code'],
    readonly left?: number
  ) {
    super(`Refund rejected: ${code}`)
    this.name = 'RefundRejectedError'
  }
}

export interface RefundInput {
  /** chosen by the client for this attempt: a second send of the same one changes nothing */
  requestId: string
  amount: number
  reason: string
  method: RefundMethod
  actorId: string
}

/**
 * Records a refund on a paid invoice. It is a transaction: two people (or two clicks)
 * refunding at once cannot together give back more than was paid, and the same
 * `requestId` is recorded once.
 */
export async function recordRefund(
  db: Firestore,
  orgId: string,
  invoiceId: string,
  input: RefundInput
): Promise<{ invoice: InvoiceDoc; duplicate: boolean }> {
  const ref = db.doc(`organizations/${orgId}/invoices/${invoiceId}`)

  const outcome = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref)
    if (!snap.exists || snap.data()?.orgId !== orgId) throw new InvoiceNotFoundError()
    const invoice = docToInvoice(snap)

    if (invoice.refunds.some((r) => r.id === input.requestId)) {
      return { invoice, duplicate: true, refund: null as Refund | null }
    }
    const check = checkRefund(invoice, input)
    if (check.ok === false) throw new RefundRejectedError(check.code, check.left)

    const refund: Refund = {
      id: input.requestId,
      amount: check.amount,
      reason: check.reason,
      method: input.method,
      at: new Date(),
      byUid: input.actorId,
    }
    const refunds = [...invoice.refunds, refund]
    // lastRefundAt lets the report find invoices refunded in a period with one simple index
    tx.update(ref, { refunds, lastRefundAt: refund.at, updatedAt: refund.at })
    return { invoice: { ...invoice, refunds }, duplicate: false, refund }
  })

  if (outcome.refund) {
    await recordInvoiceEvent(db, orgId, invoiceId, {
      type: 'refunded',
      cause: 'staff_refund',
      actorRole: 'staff',
      actorId: input.actorId,
      from: 'paid',
      to: 'paid',
      amount: outcome.refund.amount,
      note: `${outcome.refund.method}: ${outcome.refund.reason}`,
    })
  }
  return { invoice: outcome.invoice, duplicate: outcome.duplicate }
}
