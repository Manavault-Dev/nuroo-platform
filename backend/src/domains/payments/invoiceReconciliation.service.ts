import type { Firestore } from 'firebase-admin/firestore'
import { docToInvoice, updateInvoiceStatus } from './invoice.service.js'
import {
  MAX_LOOKUPS_PER_RUN,
  PAID_RECHECK_DAYS,
  classify,
  type Discrepancy,
  type OurStatus,
} from './invoiceReconciliation.js'
import {
  listOpenIncidents,
  recordPaymentIncidentOnce,
  resolvePaymentIncident,
  type PaymentIncidentKind,
} from './paymentIncidents.js'
import type { PaymentProvider } from './providers/PaymentProvider.interface.js'
import { getOrgPaymentProvider } from './providers/registry.js'
import { todayInOrgTime } from './invoiceReport.js'

export interface ReconciliationResult {
  orgId: string
  /** false when the organization has no payment provider connected: nothing to compare with */
  providerConfigured: boolean
  /** invoices asked about at the provider */
  checked: number
  matched: number
  /** the provider could not say anything useful about these */
  inconclusive: number
  /** payments the provider had and we had missed, now recorded */
  healed: number
  /** everything that did not agree, healed ones included */
  discrepancies: Discrepancy[]
  /** problems opened for a person to look at (only news, not ones already open) */
  newIncidents: number
  /** problems that no longer exist, closed by this run */
  resolvedIncidents: number
  errors: number
  /** there were more invoices than one run looks at: the rest is checked next time */
  partial: boolean
  /** nothing was written */
  dryRun: boolean
}

const DAY_MS = 86_400_000

const INCIDENT_FOR: Partial<Record<Discrepancy['kind'], PaymentIncidentKind>> = {
  not_paid_at_provider: 'paid_not_confirmed',
  link_dead: 'payment_link_dead',
  unknown_at_provider: 'unknown_at_provider',
}

async function inChunks<T>(
  items: T[],
  size: number,
  fn: (item: T) => Promise<void>
): Promise<void> {
  for (let i = 0; i < items.length; i += size) {
    await Promise.all(items.slice(i, i + size).map(fn))
  }
}

/**
 * Compares an organization's invoices with what the payment provider says about each
 * payment: the unpaid ones (money that may be waiting) first, then recently paid ones
 * (money that may not be real).
 *
 * Only one thing is ever changed by itself: a payment the provider confirms but we never
 * heard about is recorded as paid. Everything else becomes an incident for a person.
 * Safe to run any number of times.
 */
export async function reconcileOrgInvoices(
  db: Firestore,
  orgId: string,
  opts: {
    now?: Date
    apply?: boolean
    provider?: PaymentProvider | null
    concurrency?: number
  } = {}
): Promise<ReconciliationResult> {
  const { now = new Date(), apply = true, concurrency = 4 } = opts
  const result: ReconciliationResult = {
    orgId,
    providerConfigured: true,
    checked: 0,
    matched: 0,
    inconclusive: 0,
    healed: 0,
    discrepancies: [],
    newIncidents: 0,
    resolvedIncidents: 0,
    errors: 0,
    partial: false,
    dryRun: !apply,
  }

  const provider =
    opts.provider !== undefined ? opts.provider : await getOrgPaymentProvider(db, orgId, 'finik')
  if (!provider) {
    result.providerConfigured = false
    return result
  }

  // ── what to ask about ────────────────────────────────────────────────────
  const base = db.collection(`organizations/${orgId}/invoices`)
  const cutoff = new Date(now.getTime() - PAID_RECHECK_DAYS * DAY_MS)
  const [pending, overdue, recentlyPaid] = await Promise.all([
    base.where('status', '==', 'pending').get(),
    base.where('status', '==', 'overdue').get(),
    base.where('paidAt', '>=', cutoff).get(),
  ])
  const candidates = new Map<string, ReturnType<typeof docToInvoice>>()
  // Unpaid first: that is where money may be waiting.
  for (const doc of [...pending.docs, ...overdue.docs, ...recentlyPaid.docs]) {
    if (!doc.data().providerPaymentId || candidates.has(doc.id)) continue
    const invoice = docToInvoice(doc)
    if (invoice.status === 'paid' && !invoice.paidAt) continue
    // A refunded payment may rightly no longer read as paid at the provider: not a discrepancy.
    if (invoice.refunds.length > 0) continue
    candidates.set(doc.id, invoice)
  }
  const toCheck = [...candidates.values()]
  if (toCheck.length > MAX_LOOKUPS_PER_RUN) result.partial = true
  const lookups = toCheck.slice(0, MAX_LOOKUPS_PER_RUN)

  const open = apply ? await listOpenIncidents(db, orgId) : []
  const openByInvoice = new Map<string, string[]>()
  for (const incident of open) {
    openByInvoice.set(incident.invoiceId, [
      ...(openByInvoice.get(incident.invoiceId) ?? []),
      incident.id,
    ])
  }
  const closeIncidentsFor = async (invoiceId: string) => {
    for (const id of openByInvoice.get(invoiceId) ?? []) {
      if (await resolvePaymentIncident(db, orgId, id, 'system')) result.resolvedIncidents++
    }
  }

  // ── ask, compare, act ────────────────────────────────────────────────────
  await inChunks(lookups, concurrency, async (invoice) => {
    const providerPaymentId = invoice.providerPaymentId as string
    const ours = invoice.status as OurStatus
    result.checked++

    let discrepancy: Discrepancy | null = null
    try {
      const providerStatus = await provider.getPaymentStatus(providerPaymentId)
      const outcome = classify(ours, providerStatus)

      if (outcome === 'match') {
        result.matched++
        if (apply) await closeIncidentsFor(invoice.invoiceId)
        return
      }
      if (outcome === 'inconclusive') {
        result.inconclusive++
        return
      }
      discrepancy = {
        invoiceId: invoice.invoiceId,
        kind: outcome,
        ours,
        provider: providerStatus,
        providerPaymentId,
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      if (/\b404\b/.test(message)) {
        discrepancy = {
          invoiceId: invoice.invoiceId,
          kind: 'unknown_at_provider',
          ours,
          provider: 'not found',
          providerPaymentId,
        }
      } else {
        result.errors++
        console.error(
          JSON.stringify({
            event: 'reconciliation_lookup_failed',
            orgId,
            invoiceId: invoice.invoiceId,
            error: message,
          })
        )
        return
      }
    }

    result.discrepancies.push(discrepancy)
    if (!apply) return

    if (discrepancy.kind === 'paid_at_provider') {
      // The provider has the money and we never heard: record it.
      await updateInvoiceStatus(
        db,
        orgId,
        invoice.invoiceId,
        'paid',
        undefined,
        providerPaymentId,
        'reconciliation'
      )
      result.healed++
      await closeIncidentsFor(invoice.invoiceId)
      return
    }

    const kind = INCIDENT_FOR[discrepancy.kind]
    if (kind) {
      const isNews = await recordPaymentIncidentOnce(db, {
        kind,
        provider: 'finik',
        transactionId: providerPaymentId,
        invoiceId: invoice.invoiceId,
        orgId,
        status: discrepancy.provider,
      })
      if (isNews) result.newIncidents++
    }
  })

  // ── the record of this run ───────────────────────────────────────────────
  if (apply) {
    await db.doc(`organizations/${orgId}/reconciliationRuns/${todayInOrgTime(now)}`).set({
      at: now,
      checked: result.checked,
      matched: result.matched,
      inconclusive: result.inconclusive,
      healed: result.healed,
      newIncidents: result.newIncidents,
      resolvedIncidents: result.resolvedIncidents,
      errors: result.errors,
      partial: result.partial,
      discrepancies: result.discrepancies.slice(0, 100),
    })
  }
  return result
}
