/**
 * The money that came in, as a list of events: the one source every report reads income from.
 *
 * Three kinds of record go into it, and each money movement counts exactly once:
 *   - rows of the payments ledger (a person recorded cash or a transfer, or Finik was reported),
 *     by the day the money came in, those taken back left out;
 *   - invoices Finik paid before the ledger existed: they have no row of their own, so each
 *     counts as one payment on the day it was paid;
 *   - refunds, by the day they were given back, counted against income.
 *
 * Pure (no database) apart from the one loader at the end; the rules are tested on their own.
 */
import type { Firestore } from 'firebase-admin/firestore'
import { docToInvoice, type InvoiceDoc } from './invoice.service.js'
import { docToPayment, type LedgerPayment, type PaymentMethod } from './invoicePayments.js'
import { todayInOrgTime } from './invoiceReport.js'

export interface IncomeEvent {
  id: string
  invoiceId: string
  childId: string
  branchId: string | null
  /** the day the money came in, YYYY-MM-DD in the organization's time */
  date: string
  amount: number
  method: PaymentMethod
  /** a ledger row, or an old Finik invoice read as one payment */
  source: 'ledger' | 'legacy'
  /** the person's uid; null for the system or an old invoice */
  recordedBy: string | null
  note: string | null
}

export interface RefundEvent {
  id: string
  invoiceId: string
  childId: string
  branchId: string | null
  date: string
  amount: number
}

const within = (day: string, from: string, to: string) => day >= from && day <= to

/** Money received between two days, and money given back between them. */
export function incomeEvents(input: {
  invoices: InvoiceDoc[]
  payments: LedgerPayment[]
  from: string
  to: string
}): { received: IncomeEvent[]; refunds: RefundEvent[] } {
  const { invoices, payments, from, to } = input
  const received: IncomeEvent[] = []
  const refunds: RefundEvent[] = []

  for (const p of payments) {
    if (p.voided || !within(p.date, from, to)) continue
    received.push({
      id: p.id,
      invoiceId: p.invoiceId,
      childId: p.childId,
      branchId: p.branchId,
      date: p.date,
      amount: p.amount,
      method: p.method,
      source: 'ledger',
      recordedBy: p.recordedBy === 'provider' ? null : p.recordedBy || null,
      note: p.note,
    })
  }

  for (const invoice of invoices) {
    if (invoice.status === 'paid' && !invoice.ledger && invoice.paidAt) {
      const date = todayInOrgTime(invoice.paidAt)
      if (within(date, from, to)) {
        received.push({
          id: `legacy_${invoice.id}`,
          invoiceId: invoice.id,
          childId: invoice.childId,
          branchId: invoice.branchId ?? null,
          date,
          amount: invoice.amount,
          method: 'finik',
          source: 'legacy',
          recordedBy: null,
          note: null,
        })
      }
    }
    for (const refund of invoice.refunds ?? []) {
      const date = todayInOrgTime(refund.at)
      if (within(date, from, to)) {
        refunds.push({
          id: refund.id,
          invoiceId: invoice.id,
          childId: invoice.childId,
          branchId: invoice.branchId ?? null,
          date,
          amount: refund.amount,
        })
      }
    }
  }
  return { received, refunds }
}

/** More payments than this in one period: say so, rather than add up a list with some missing. */
export const MAX_LEDGER_ROWS = 5000

/** The ledger rows dated between two days. One range on one field: no extra index. */
export async function loadLedgerPayments(
  db: Firestore,
  orgId: string,
  from: string,
  to: string
): Promise<{ payments: LedgerPayment[]; truncated: boolean }> {
  const snap = await db
    .collection(`organizations/${orgId}/payments`)
    .where('date', '>=', from)
    .where('date', '<=', to)
    .limit(MAX_LEDGER_ROWS + 1)
    .get()
  return {
    payments: snap.docs.slice(0, MAX_LEDGER_ROWS).map((d) => docToPayment(d.id, d.data())),
    truncated: snap.docs.length > MAX_LEDGER_ROWS,
  }
}

/** Invoices by id, for payments whose invoice was not in the period (a part paid, the rest later). */
export async function loadInvoicesById(
  db: Firestore,
  orgId: string,
  ids: string[]
): Promise<InvoiceDoc[]> {
  const found: InvoiceDoc[] = []
  for (let i = 0; i < ids.length; i += 25) {
    const snaps = await Promise.all(
      ids.slice(i, i + 25).map((id) => db.doc(`organizations/${orgId}/invoices/${id}`).get())
    )
    for (const snap of snaps) if (snap.exists) found.push(docToInvoice(snap))
  }
  return found
}
