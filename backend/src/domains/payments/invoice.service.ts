import admin from 'firebase-admin'
import type { Firestore } from 'firebase-admin/firestore'
import { getOrgPaymentProvider } from './providers/registry.js'
import type {
  CreateInvoiceInput,
  PaymentStatus,
  InvoiceStatus,
} from './providers/PaymentProvider.interface.js'
import { config } from '../../config/index.js'
import { providerPaymentData, providerPaymentId } from './invoicePayments.js'
import { recordInvoiceEvent } from './invoiceEvents.js'
import { onInvoicePaid } from './invoiceSourceHooks.js'
import { resolveSourceType, type InvoiceSourceType } from './invoiceSource.js'
import { isRefundMethod, type Refund } from './invoiceRefunds.js'

export interface InvoiceDoc {
  id: string
  invoiceId: string
  orgId: string
  parentId: string
  childId: string
  amount: number
  currency: 'KGS'
  description: string
  dueDate: string
  status: InvoiceStatus
  /** Denormalized from the child's org-link branchId at creation time (enterprise scoping). */
  branchId?: string | null
  providerPaymentId?: string
  paymentUrl?: string
  billingProfileId?: string
  periodStart?: string // 'YYYY-MM-DD'
  periodEnd?: string // 'YYYY-MM-DD'
  provider?: 'finik'
  /** what the invoice is for: tuition, a booking, a course, an event ticket, or typed in by hand */
  sourceType: InvoiceSourceType
  /** the booking, course or event it is for, when there is one */
  sourceId?: string
  /** set on a one-time charge that is an entry fee */
  chargeKind?: 'entry_fee'
  /** money given back, newest last; the invoice itself stays paid */
  refunds: Refund[]
  /** the child's name when the invoice was made, for a child the organization does not list */
  childName?: string
  createdBy: string
  createdAt: Date
  updatedAt: Date
  /** the day it was paid in full; absent while something is still owed */
  paidAt?: Date
  /**
   * What has been paid so far (a part, or all). Invoices paid through Finik before payments were
   * recorded one by one read as paid in full.
   */
  paidAmount: number
  /** its payments are rows of the payments ledger; false for an invoice paid before the ledger */
  ledger: boolean
}

function parseRefunds(raw: unknown): Refund[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter((r) => r && typeof r.amount === 'number')
    .map((r) => ({
      id: String(r.id ?? ''),
      amount: r.amount,
      reason: String(r.reason ?? ''),
      method: isRefundMethod(r.method) ? r.method : 'other',
      at: r.at?.toDate ? r.at.toDate() : new Date(r.at),
      byUid: String(r.byUid ?? ''),
    }))
}

export function docToInvoice(
  doc: admin.firestore.DocumentSnapshot | admin.firestore.QueryDocumentSnapshot
): InvoiceDoc {
  const d = doc.data()!
  return {
    id: doc.id,
    invoiceId: doc.id,
    orgId: d.orgId,
    parentId: d.parentId,
    childId: d.childId,
    amount: d.amount,
    currency: d.currency,
    description: d.description,
    dueDate: d.dueDate,
    status: d.status,
    branchId: d.branchId ?? null,
    providerPaymentId: d.providerPaymentId ?? undefined,
    paymentUrl: d.paymentUrl ?? undefined,
    billingProfileId: d.billingProfileId ?? undefined,
    periodStart: d.periodStart ?? undefined,
    periodEnd: d.periodEnd ?? undefined,
    provider: d.provider ?? undefined,
    sourceType: resolveSourceType(d),
    sourceId: d.sourceId ?? undefined,
    chargeKind: d.chargeKind === 'entry_fee' ? 'entry_fee' : undefined,
    refunds: parseRefunds(d.refunds),
    childName: d.childName ?? undefined,
    createdBy: d.createdBy,
    createdAt: d.createdAt?.toDate() ?? new Date(),
    updatedAt: d.updatedAt?.toDate() ?? new Date(),
    paidAt: d.paidAt?.toDate() ?? undefined,
    paidAmount:
      typeof d.paidAmount === 'number' ? d.paidAmount : d.status === 'paid' ? d.amount : 0,
    ledger: d.ledger === true,
  }
}

export async function createInvoice(
  db: Firestore,
  orgId: string,
  input: Omit<
    CreateInvoiceInput,
    'invoiceId' | 'callbackUrl' | 'returnUrl' | 'orgId' | 'childId'
  > & {
    /** a booking or ticket may be paid for no child in particular */
    childId?: string | null
    childName?: string | null
    sourceType?: InvoiceSourceType
    sourceId?: string | null
    /** made by a parent paying at checkout, not by a person at the organization */
    checkout?: boolean
  },
  createdBy: string
): Promise<InvoiceDoc> {
  const provider = await getOrgPaymentProvider(db, orgId, 'finik')

  if (!provider) {
    throw new Error(
      'Payment provider is not connected. Please configure Finik in organization settings.'
    )
  }

  const invoiceRef = db.collection(`organizations/${orgId}/invoices`).doc()
  const invoiceId = invoiceRef.id

  const childId = input.childId ?? ''
  const childLinkSnap = childId
    ? await db.doc(`organizations/${orgId}/children/${childId}`).get()
    : null
  const branchId = (childLinkSnap?.data()?.branchId as string | null | undefined) ?? null

  const backendUrl = config.BACKEND_PUBLIC_URL?.replace(/\/$/, '') ?? 'http://localhost:3101'

  const callbackUrl = `${backendUrl}/webhooks/finik`
  // returnUrl is where Finik redirects the PARENT after payment — must be the mobile deep link
  const returnUrl = `nuroo://invoices/${invoiceId}?status=paid`

  const result = await provider.createInvoice({
    orgId,
    parentId: input.parentId,
    childId,
    amount: input.amount,
    currency: input.currency,
    description: input.description,
    dueDate: input.dueDate,
    invoiceId,
    callbackUrl,
    returnUrl,
  })

  const now = admin.firestore.FieldValue.serverTimestamp()
  const docData = {
    orgId,
    parentId: input.parentId,
    childId,
    ...(input.childName ? { childName: input.childName } : {}),
    amount: input.amount,
    currency: input.currency,
    description: input.description,
    dueDate: input.dueDate,
    status: result.status,
    branchId,
    providerPaymentId: result.providerPaymentId,
    paymentUrl: result.paymentUrl,
    sourceType: input.sourceType ?? 'manual',
    sourceId: input.sourceId ?? null,
    createdBy,
    createdAt: now,
    updatedAt: now,
  }

  await invoiceRef.set(docData)
  const byParentCheckout = input.checkout === true
  await recordInvoiceEvent(db, orgId, invoiceId, {
    type: 'created',
    cause: byParentCheckout ? 'booking_checkout' : 'manual',
    actorRole: byParentCheckout ? 'system' : 'staff',
    actorId: createdBy,
    to: result.status,
    amount: input.amount,
    sourceType: docData.sourceType,
  })

  // Create activity feed entry best-effort (only for an invoice that is for a child)
  try {
    if (!childId) throw new Error('no child')
    await db.collection(`children/${childId}/activityFeed`).add({
      organizationId: orgId,
      childId,
      type: 'system_event',
      visibility: 'parent_visible',
      authorId: createdBy,
      authorRole: 'org_admin',
      authorName: 'System',
      title: 'Invoice created',
      body: `Invoice for ${input.amount} ${input.currency} created.`,
      relatedEntityType: 'child',
      relatedEntityId: invoiceId,
      metadata: { invoiceId, amount: input.amount, currency: input.currency },
      unreadBy: [input.parentId],
      commentCount: 0,
      hasParentComment: false,
      createdAt: now,
      updatedAt: now,
    })
  } catch {
    // best-effort
  }

  const snap = await invoiceRef.get()
  return docToInvoice(snap)
}

export async function listInvoices(
  db: Firestore,
  orgId: string,
  filters?: {
    parentId?: string
    status?: InvoiceStatus
    limit?: number
    month?: string
    branchId?: string
    sourceType?: InvoiceSourceType
  }
): Promise<InvoiceDoc[]> {
  const limit = Math.min(filters?.limit ?? 50, 200)

  // status/branchId use composite indexes (see firestore.indexes.json); parentId/month
  // stay in-memory since they're rarely combined and don't justify more indexes.
  let q = db
    .collection(`organizations/${orgId}/invoices`)
    .orderBy('createdAt', 'desc') as admin.firestore.Query

  if (filters?.status) {
    q = q.where('status', '==', filters.status)
  }

  if (filters?.branchId) {
    q = q.where('branchId', '==', filters.branchId)
  }

  // Fetch a larger page so in-memory filtering still returns `limit` docs
  const needsInMemoryFilter = filters?.parentId || filters?.month || filters?.sourceType
  const fetchLimit = needsInMemoryFilter ? limit * 4 : limit
  const snap = await q.limit(Math.min(fetchLimit, 800)).get()
  let docs = snap.docs.map(docToInvoice)

  if (filters?.parentId) {
    docs = docs.filter((d) => d.parentId === filters.parentId)
  }

  // The source of older invoices is worked out when they are read, so this filter is in memory too.
  if (filters?.sourceType) {
    docs = docs.filter((d) => d.sourceType === filters.sourceType)
  }

  // Filter by month: dueDate starts with 'YYYY-MM'
  if (filters?.month) {
    docs = docs.filter((d) => d.dueDate?.startsWith(filters.month!))
  }

  return docs.slice(0, limit)
}

export async function getInvoice(
  db: Firestore,
  orgId: string,
  invoiceId: string
): Promise<InvoiceDoc | null> {
  const snap = await db.doc(`organizations/${orgId}/invoices/${invoiceId}`).get()
  if (!snap.exists) return null
  const invoice = docToInvoice(snap)
  if (invoice.orgId !== orgId) return null
  return invoice
}

export async function cancelInvoice(
  db: Firestore,
  orgId: string,
  invoiceId: string,
  canceledBy?: string
): Promise<InvoiceDoc> {
  const invoice = await getInvoice(db, orgId, invoiceId)
  if (!invoice) {
    throw new Error('Invoice not found')
  }
  if (!['pending', 'upcoming', 'overdue'].includes(invoice.status)) {
    throw new Error(`Cannot cancel invoice with status: ${invoice.status}`)
  }
  if (invoice.paidAmount > 0) {
    throw new Error('Cannot cancel an invoice that has payments: take the payments back first')
  }

  const provider = await getOrgPaymentProvider(db, orgId, 'finik')
  if (provider && invoice.providerPaymentId) {
    try {
      await provider.cancelInvoice(invoice.providerPaymentId)
    } catch {
      // best-effort: still mark as canceled locally
    }
  }

  const now = admin.firestore.FieldValue.serverTimestamp()
  await db.doc(`organizations/${orgId}/invoices/${invoiceId}`).update({
    status: 'canceled',
    updatedAt: now,
  })
  await recordInvoiceEvent(db, orgId, invoiceId, {
    type: 'status_changed',
    cause: 'staff_cancel',
    actorRole: 'staff',
    actorId: canceledBy ?? null,
    from: invoice.status,
    to: 'canceled',
  })

  const snap = await db.doc(`organizations/${orgId}/invoices/${invoiceId}`).get()
  return docToInvoice(snap)
}

export class InvoiceNotFoundError extends Error {
  constructor() {
    super('Invoice not found')
    this.name = 'InvoiceNotFoundError'
  }
}

/**
 * Applies what the provider reported. Safe to repeat, and safe against out-of-order
 * news: once an invoice is paid it stays paid. A late "failed" or "expired" about an
 * earlier attempt must not undo a payment that was received, and a second "paid" must
 * not move the date or add a second entry to the child's feed.
 */
export async function updateInvoiceStatus(
  db: Firestore,
  orgId: string,
  invoiceId: string,
  status: PaymentStatus,
  paidAt?: Date,
  /** the provider's payment number, kept in the invoice's history */
  transactionId?: string,
  /** who found out: the provider's own webhook, or our check against the provider */
  cause: 'provider_webhook' | 'reconciliation' = 'provider_webhook'
): Promise<InvoiceDoc> {
  // Verify existence before updating to avoid unhandled NOT_FOUND throws from webhooks
  const existing = await getInvoice(db, orgId, invoiceId)
  if (!existing) {
    throw new InvoiceNotFoundError()
  }
  if (existing.status === 'paid') {
    // A repeat of "paid" is nothing to report; anything else is news worth keeping.
    if (status !== 'paid') {
      await recordInvoiceEvent(db, orgId, invoiceId, {
        type: 'ignored',
        cause,
        actorRole: 'provider',
        from: 'paid',
        to: status,
        transactionId,
        note: 'The invoice was already paid; the update was not applied.',
      })
    }
    return existing
  }

  const now = admin.firestore.FieldValue.serverTimestamp()
  const updates: Record<string, unknown> = {
    status,
    updatedAt: now,
  }

  if (status === 'paid') {
    // Default to server time if caller does not supply paidAt
    updates.paidAt = paidAt ?? new Date()
    // The money goes into the payments ledger first, under an id fixed for this invoice: if
    // the next write fails and the provider reports again, the same row is written, not a second.
    await db
      .doc(`organizations/${orgId}/payments/${providerPaymentId(invoiceId)}`)
      .set(providerPaymentData(existing, updates.paidAt as Date, transactionId))
    updates.paidAmount = existing.amount
    updates.ledger = true
  }

  await db.doc(`organizations/${orgId}/invoices/${invoiceId}`).update(updates)
  if (existing.status !== status) {
    await recordInvoiceEvent(db, orgId, invoiceId, {
      type: 'status_changed',
      cause,
      actorRole: 'provider',
      from: existing.status,
      to: status,
      transactionId,
      amount: status === 'paid' ? existing.amount : null,
    })
  }

  if (status === 'paid') {
    // What the invoice was for learns it is paid (a held booking is confirmed paid).
    // Best-effort: the money is already recorded and must not be undone by a failure here.
    try {
      await onInvoicePaid(db, existing, updates.paidAt as Date, transactionId)
    } catch (err) {
      console.error('[Invoice] Source hook failed:', err)
    }
  }

  if (status === 'paid') {
    // best-effort activity event
    try {
      const invoiceSnap = await db.doc(`organizations/${orgId}/invoices/${invoiceId}`).get()
      const invData = invoiceSnap.data()
      if (invData?.childId) {
        await db.collection(`children/${invData.childId}/activityFeed`).add({
          organizationId: orgId,
          childId: invData.childId,
          type: 'system_event',
          visibility: 'parent_visible',
          authorId: 'system',
          authorRole: 'system',
          authorName: 'System',
          title: 'Payment received',
          body: `Invoice payment of ${invData.amount} ${invData.currency} received.`,
          relatedEntityType: 'child',
          relatedEntityId: invoiceId,
          metadata: { invoiceId, status },
          unreadBy: [],
          commentCount: 0,
          hasParentComment: false,
          createdAt: now,
          updatedAt: now,
        })
      }
    } catch {
      // best-effort
    }
  }

  const snap = await db.doc(`organizations/${orgId}/invoices/${invoiceId}`).get()
  return docToInvoice(snap)
}
