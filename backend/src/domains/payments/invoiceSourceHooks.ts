/**
 * What an invoice being paid means for the thing it was issued for. A booking that was
 * waiting for its money becomes paid. If the booking had already been released (the day
 * ran out and the slot went back to the schedule) the money arrived too late: that is a
 * problem for a person, never silently dropped.
 */
import type { Firestore } from 'firebase-admin/firestore'
import type { InvoiceDoc } from './invoice.service.js'
import { recordPaymentIncident } from './paymentIncidents.js'

export async function onInvoicePaid(
  db: Firestore,
  invoice: Pick<InvoiceDoc, 'orgId' | 'invoiceId' | 'sourceType' | 'sourceId' | 'parentId'>,
  paidAt: Date,
  transactionId?: string
): Promise<void> {
  if (invoice.sourceType !== 'booking' || !invoice.sourceId) return

  const ref = db.doc(`organizations/${invoice.orgId}/bookings/${invoice.sourceId}`)
  const snap = await ref.get()
  if (!snap.exists) return
  const booking = snap.data() as { paymentStatus?: string | null; parentId?: string }

  if (booking.paymentStatus === 'pending') {
    const update = {
      paymentStatus: 'paid',
      paidAt: paidAt.toISOString(),
      updatedAt: new Date().toISOString(),
    }
    await ref.update(update)
    await db
      .doc(`userBookings/${booking.parentId ?? invoice.parentId}/items/${invoice.sourceId}`)
      .update(update)
      .catch(() => {})
    return
  }

  if (booking.paymentStatus === 'released') {
    await recordPaymentIncident(db, {
      kind: 'booking_paid_after_release',
      provider: 'finik',
      transactionId: transactionId ?? '',
      invoiceId: invoice.invoiceId,
      orgId: invoice.orgId,
      status: 'paid',
    })
  }
}
