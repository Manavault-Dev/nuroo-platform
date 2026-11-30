/**
 * Reconciliation with the payment provider: does what we think about each invoice agree
 * with what Finik says about its payment?
 *
 * The cases that matter, and what to do about each:
 *   paid_at_provider     Finik says paid, we say unpaid. The webhook was lost. The money is
 *                        there: record it (this is the one thing done automatically).
 *   not_paid_at_provider We say paid, Finik says failed/expired/canceled. Never changed by
 *                        a program: someone must look, because it could be money we do not have.
 *   link_dead            We say unpaid, Finik says the payment can no longer be made. Parents
 *                        are being asked to pay through a link that does not work.
 *   unknown_at_provider  Finik has no such payment.
 *
 * Pure (no database, no network): the rules are unit-tested.
 */
import type { PaymentStatus } from './providers/PaymentProvider.interface.js'

export type OurStatus = 'upcoming' | 'pending' | 'overdue' | 'paid' | PaymentStatus

export type Reconciliation =
  | 'match'
  | 'paid_at_provider'
  | 'not_paid_at_provider'
  | 'link_dead'
  /** nothing to compare: we did not ask the provider, or it cannot tell us yet */
  | 'inconclusive'

const UNPAID = new Set<string>(['pending', 'overdue'])
/** Finik has settled on "this payment will not happen". */
const PROVIDER_FINAL_NOT_PAID = new Set<PaymentStatus>(['failed', 'expired', 'canceled'])

/**
 * `provider` is what Finik reported. "pending" from Finik is not an answer we act on: an
 * unknown or in-progress status is read as pending, so it proves nothing either way.
 */
export function classify(ours: OurStatus, provider: PaymentStatus): Reconciliation {
  if (ours === 'paid') {
    if (provider === 'paid') return 'match'
    return PROVIDER_FINAL_NOT_PAID.has(provider) ? 'not_paid_at_provider' : 'inconclusive'
  }
  if (!UNPAID.has(ours)) return 'inconclusive' // canceled, failed, expired, upcoming: not ours to question
  if (provider === 'paid') return 'paid_at_provider'
  if (PROVIDER_FINAL_NOT_PAID.has(provider)) return 'link_dead'
  return 'match' // both say "waiting"
}

export type DiscrepancyKind =
  | Exclude<Reconciliation, 'match' | 'inconclusive'>
  | 'unknown_at_provider'

/** The window for double-checking invoices we already marked paid. */
export const PAID_RECHECK_DAYS = 14
/** Most invoices looked up per organization per run: the provider is not asked for everything at once. */
export const MAX_LOOKUPS_PER_RUN = 200

export interface Discrepancy {
  invoiceId: string
  kind: DiscrepancyKind
  ours: string
  provider: string
  providerPaymentId: string
}
