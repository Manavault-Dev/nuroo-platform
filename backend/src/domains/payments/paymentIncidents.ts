import * as Sentry from '@sentry/node'
import type { Firestore } from 'firebase-admin/firestore'

/**
 * A payment that could not be tied to an invoice, or that needs a person to look at it.
 *
 * Money received must never vanish into a log line: each of these is kept in
 * `paymentIncidents` (open until someone resolves it) and reported to monitoring. This is
 * also where reconciliation with the provider starts: the list of what did not match.
 */
export type PaymentIncidentKind =
  /** the provider named an invoice that does not exist in that organization */
  | 'invoice_not_found'
  /** the payment carried no usable organization or invoice reference */
  | 'unmatched_payment'
  /** we say paid, the provider says the payment did not go through */
  | 'paid_not_confirmed'
  /** unpaid on our side, and the provider can no longer take that payment: the link is dead */
  | 'payment_link_dead'
  /** the provider has no such payment */
  | 'unknown_at_provider'
  /** a booking was charged for, but the invoice could not be made: the parent was not asked to pay */
  | 'booking_invoice_failed'
  /** money arrived for a booking that had already been released: it must be refunded or restored */
  | 'booking_paid_after_release'

export interface PaymentIncidentInput {
  kind: PaymentIncidentKind
  provider: 'finik'
  transactionId: string
  invoiceId: string
  orgId: string
  /** the status the provider reported (paid, failed, …) */
  status: string
}

export async function recordPaymentIncident(
  db: Firestore,
  incident: PaymentIncidentInput
): Promise<void> {
  Sentry.captureMessage(`payment_incident:${incident.kind}`, {
    level: 'error',
    extra: { ...incident },
  })
  try {
    await db.collection('paymentIncidents').add({
      ...incident,
      resolved: false,
      createdAt: new Date(),
    })
  } catch (err) {
    // The report to monitoring above is already out; do not fail the webhook over the log.
    Sentry.captureException(err)
  }
}

const incidentId = (kind: string, orgId: string, invoiceId: string) =>
  `${kind}__${orgId}__${invoiceId}`.replace(/\//g, '_')

/**
 * Records a problem found by reconciliation, once. The same invoice with the same problem
 * seen again on tomorrow's run is not a new incident: it stays the one that is open.
 * Returns true when this is news (a new incident, or one that had been resolved and came back).
 */
export async function recordPaymentIncidentOnce(
  db: Firestore,
  incident: PaymentIncidentInput
): Promise<boolean> {
  const ref = db.doc(
    `paymentIncidents/${incidentId(incident.kind, incident.orgId, incident.invoiceId)}`
  )
  const existing = await ref.get()
  if (existing.exists && existing.data()?.resolved !== true) return false

  Sentry.captureMessage(`payment_incident:${incident.kind}`, {
    level: 'error',
    extra: { ...incident },
  })
  await ref.set({ ...incident, resolved: false, createdAt: new Date() })
  return true
}

/** The incidents of one organization that nobody has dealt with yet, newest first. */
export async function listOpenIncidents(
  db: Firestore,
  orgId: string
): Promise<Array<PaymentIncidentInput & { id: string; createdAt: string }>> {
  const snap = await db
    .collection('paymentIncidents')
    .where('orgId', '==', orgId)
    .where('resolved', '==', false)
    .get()
  return snap.docs
    .map((doc) => {
      const d = doc.data()
      const at = d.createdAt?.toDate ? d.createdAt.toDate() : new Date(d.createdAt)
      return { id: doc.id, ...(d as PaymentIncidentInput), createdAt: at.toISOString() }
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

/** Marks an incident as dealt with. Returns false when it is not this organization's. */
export async function resolvePaymentIncident(
  db: Firestore,
  orgId: string,
  id: string,
  resolvedBy: string
): Promise<boolean> {
  const ref = db.doc(`paymentIncidents/${id}`)
  const snap = await ref.get()
  if (!snap.exists || snap.data()?.orgId !== orgId) return false
  await ref.update({ resolved: true, resolvedBy, resolvedAt: new Date() })
  return true
}
