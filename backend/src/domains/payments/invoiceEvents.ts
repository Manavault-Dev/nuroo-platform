import type { Firestore } from 'firebase-admin/firestore'

/**
 * The history of one invoice: who created it, every change of status and why, and the
 * updates from the provider that were ignored (a late "failed" after the invoice was
 * paid). Append-only, kept under the invoice itself:
 * `organizations/{orgId}/invoices/{invoiceId}/events/{id}`.
 *
 * It answers the questions that come up with money: "when was this paid, and was it the
 * provider or a person who said so?", "why does it say canceled?". Writing an entry
 * never blocks or fails the change it describes.
 */

export type InvoiceEventType =
  | 'created'
  | 'status_changed'
  | 'ignored'
  | 'reminder_sent'
  | 'refunded'
  | 'payment_recorded'
  | 'payment_voided'

/** What caused the change. */
export type InvoiceEventCause =
  | 'manual' // a person created it
  | 'monthly_generation' // the monthly billing run
  | 'provider_webhook' // the payment provider reported it
  | 'staff_cancel' // a person canceled it
  | 'overdue_check' // the daily check found it past due
  | 'reminder_schedule' // the payment reminder schedule
  | 'reconciliation' // found by checking against the payment provider
  | 'staff_refund' // a person recorded a refund
  | 'staff_payment' // a person recorded a payment, or took one back
  | 'booking_checkout' // made when a parent booked and had to pay
  | 'historical_entry' // a month paid before the center used the system, written in afterwards

export type InvoiceActorRole = 'staff' | 'system' | 'provider'

export interface InvoiceEventInput {
  type: InvoiceEventType
  cause: InvoiceEventCause
  actorRole: InvoiceActorRole
  /** the person, when staff did it */
  actorId?: string | null
  from?: string | null
  to?: string | null
  /** the provider's payment number, for webhook changes */
  transactionId?: string | null
  amount?: number | null
  sourceType?: string | null
  note?: string | null
}

export interface InvoiceEvent extends Required<Omit<InvoiceEventInput, never>> {
  id: string
  /** ISO time */
  at: string
}

const eventsPath = (orgId: string, invoiceId: string) =>
  `organizations/${orgId}/invoices/${invoiceId}/events`

const clean = (input: InvoiceEventInput) => ({
  type: input.type,
  cause: input.cause,
  actorRole: input.actorRole,
  actorId: input.actorId ?? null,
  from: input.from ?? null,
  to: input.to ?? null,
  transactionId: input.transactionId ?? null,
  amount: input.amount ?? null,
  sourceType: input.sourceType ?? null,
  note: input.note ?? null,
})

/** Writes one entry. Never throws: the journal must not break a payment. */
export async function recordInvoiceEvent(
  db: Firestore,
  orgId: string,
  invoiceId: string,
  input: InvoiceEventInput
): Promise<void> {
  try {
    await db.collection(eventsPath(orgId, invoiceId)).add({ ...clean(input), at: new Date() })
  } catch (err) {
    console.error('[InvoiceEvents] Failed to write entry:', err)
  }
}

/** Many invoices at once (the daily overdue check): entries are written in batches. */
export async function recordInvoiceEventsBulk(
  db: Firestore,
  orgId: string,
  invoiceIds: string[],
  input: InvoiceEventInput
): Promise<void> {
  const BATCH = 400
  for (let i = 0; i < invoiceIds.length; i += BATCH) {
    try {
      const batch = db.batch()
      const at = new Date()
      for (const id of invoiceIds.slice(i, i + BATCH)) {
        batch.set(db.collection(eventsPath(orgId, id)).doc(), { ...clean(input), at })
      }
      await batch.commit()
    } catch (err) {
      console.error('[InvoiceEvents] Failed to write bulk entries:', err)
    }
  }
}

/** The history of an invoice, oldest first. */
export async function listInvoiceEvents(
  db: Firestore,
  orgId: string,
  invoiceId: string,
  limit = 200
): Promise<InvoiceEvent[]> {
  const snap = await db
    .collection(eventsPath(orgId, invoiceId))
    .orderBy('at', 'asc')
    .limit(Math.min(limit, 500))
    .get()
  return snap.docs.map((doc) => {
    const data = doc.data()
    const at = data.at?.toDate ? data.at.toDate() : new Date(data.at)
    return { id: doc.id, ...clean(data as InvoiceEventInput), at: at.toISOString() }
  }) as InvoiceEvent[]
}
