/**
 * Turnover (GMV) for a period: money that really came in through payments, less what was
 * given back. Only confirmed payments count: an invoice that is only expected or overdue is
 * not turnover. Pure: the numbers come from the report the server already computed.
 */
import type { InvoiceSourceType, InvoiceSummary } from './api'

const round2 = (n: number) => Math.round(n * 100) / 100

export interface GmvRow {
  source: InvoiceSourceType
  /** confirmed payments */
  received: number
  refunded: number
  /** received less refunded */
  net: number
  payments: number
}

export interface Gmv {
  net: number
  received: number
  refunded: number
  /** sources with any money in or out, biggest first */
  rows: GmvRow[]
}

export function gmvOf(summary: InvoiceSummary): Gmv {
  const rows: GmvRow[] = (
    Object.entries(summary.bySource) as Array<
      [InvoiceSourceType, NonNullable<InvoiceSummary['bySource'][InvoiceSourceType]>]
    >
  )
    .map(([source, b]) => ({
      source,
      received: b.received.amount,
      refunded: b.refunded?.amount ?? 0,
      net: round2(b.received.amount - (b.refunded?.amount ?? 0)),
      payments: b.received.count,
    }))
    .filter((r) => r.received > 0 || r.refunded > 0)
    .sort((a, b) => b.net - a.net)
  return {
    net: round2(summary.received.amount - (summary.refunded?.amount ?? 0)),
    received: summary.received.amount,
    refunded: summary.refunded?.amount ?? 0,
    rows,
  }
}
