/**
 * The receipt for a paid invoice: a confirmation of payment the parent can keep and show.
 * It is NOT a fiscal receipt (кассовый чек): the organization's own cash register or
 * accounting issues that, where the law requires it. This says so on its face.
 *
 * Pure (no database): which fields appear, and the receipt number, are unit-tested.
 */
import type { InvoiceDoc } from './invoice.service.js'
import { refundedTotal, type Refund } from './invoiceRefunds.js'
import { REPORT_TZ } from './invoiceReport.js'

export interface Receipt {
  /** NP-202612-A1B2C3: the month it was paid, and the end of the invoice id */
  number: string
  invoiceId: string
  orgName: string
  parentName: string
  childName: string
  description: string
  amount: number
  currency: string
  paidAt: string | null
  /** the payment number at the payment provider, when we have it */
  providerPaymentId: string | null
  /** always false: this is a confirmation of payment, not a fiscal receipt */
  fiscal: false
  refunds: Array<Pick<Refund, 'id' | 'amount' | 'method'> & { at: string }>
  refundedTotal: number
  /** what stays with the organization after refunds */
  netAmount: number
}

export function receiptNumber(invoiceId: string, paidAt: Date | undefined): string {
  const month = paidAt
    ? new Intl.DateTimeFormat('en-CA', { timeZone: REPORT_TZ, year: 'numeric', month: '2-digit' })
        .format(paidAt)
        .replace('-', '')
    : '000000'
  return `NP-${month}-${invoiceId.slice(-6).toUpperCase()}`
}

export function buildReceipt(input: {
  invoice: InvoiceDoc
  orgName: string
  parentName: string
  childName: string
}): Receipt {
  const { invoice } = input
  const refunded = refundedTotal(invoice)
  return {
    number: receiptNumber(invoice.invoiceId, invoice.paidAt),
    invoiceId: invoice.invoiceId,
    orgName: input.orgName,
    parentName: input.parentName,
    childName: input.childName,
    description: invoice.description ?? '',
    amount: invoice.amount,
    currency: invoice.currency,
    paidAt: invoice.paidAt ? invoice.paidAt.toISOString() : null,
    providerPaymentId: invoice.providerPaymentId ?? null,
    fiscal: false,
    // the reason and who recorded it are the organization's business, not the parent's
    refunds: (invoice.refunds ?? []).map((r) => ({
      id: r.id,
      amount: r.amount,
      method: r.method,
      at: r.at.toISOString(),
    })),
    refundedTotal: refunded,
    netAmount: Math.round((invoice.amount - refunded) * 100) / 100,
  }
}
