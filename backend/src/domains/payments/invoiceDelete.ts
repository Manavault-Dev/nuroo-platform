/**
 * Deleting an invoice that should never have been there (a test, a mistake). Only an invoice
 * with no money behind it can go: one with payments or refunds is part of the organization's
 * income history, and removing it would change what was earned. Pure rule plus the deletion.
 */
import type { Firestore } from 'firebase-admin/firestore'
import { getOrgPaymentProvider } from './providers/registry.js'
import type { InvoiceDoc } from './invoice.service.js'

export type DeleteRefusal = 'HAS_PAYMENTS' | 'HAS_REFUNDS' | 'PLAN_CHARGE'

/** May this invoice be deleted? No if any money was paid on it or given back. */
export function checkDelete(
  invoice: Pick<InvoiceDoc, 'id' | 'status' | 'paidAmount' | 'refunds'>
): { ok: true } | { ok: false; code: DeleteRefusal } {
  if ((invoice.refunds ?? []).length > 0) return { ok: false, code: 'HAS_REFUNDS' }
  if (invoice.status === 'paid' || invoice.paidAmount > 0)
    return { ok: false, code: 'HAS_PAYMENTS' }
  // made by a child's plan: deleting it only makes the next look at the board make it again
  if (invoice.id.startsWith('fee_')) return { ok: false, code: 'PLAN_CHARGE' }
  return { ok: true }
}

const DELETE_BATCH = 400

/** Delete every document of a collection, in batches Firestore accepts. */
async function deleteAll(db: Firestore, docs: Array<{ ref: unknown }>): Promise<void> {
  for (let i = 0; i < docs.length; i += DELETE_BATCH) {
    const batch = db.batch()
    for (const d of docs.slice(i, i + DELETE_BATCH)) {
      batch.delete(d.ref as Parameters<typeof batch.delete>[0])
    }
    await batch.commit()
  }
}

/**
 * Remove the invoice with its history and its (taken-back) payment rows. If its Finik link is
 * still live, that is canceled first so a parent cannot pay an invoice that no longer exists.
 */
export async function deleteInvoiceAndHistory(
  db: Firestore,
  orgId: string,
  invoice: InvoiceDoc
): Promise<void> {
  if (invoice.providerPaymentId && ['pending', 'upcoming', 'overdue'].includes(invoice.status)) {
    try {
      const provider = await getOrgPaymentProvider(db, orgId, 'finik')
      if (provider) await provider.cancelInvoice(invoice.providerPaymentId)
    } catch {
      // best-effort, as when an invoice is canceled: the link may already be dead
    }
  }
  const invoiceRef = db.doc(`organizations/${orgId}/invoices/${invoice.id}`)
  const [events, payments] = await Promise.all([
    db.collection(`organizations/${orgId}/invoices/${invoice.id}/events`).get(),
    db.collection(`organizations/${orgId}/payments`).where('invoiceId', '==', invoice.id).get(),
  ])
  await deleteAll(db, [...events.docs, ...payments.docs])
  await invoiceRef.delete()
}
