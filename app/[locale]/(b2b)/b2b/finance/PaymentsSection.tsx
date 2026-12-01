'use client'

import { InvoiceHistoryModal } from '@/components/b2b/InvoiceHistoryModal'
import { ReceiptModal } from '@/components/b2b/ReceiptModal'
import { RefundModal } from '@/components/b2b/RefundModal'
import { GitBranch } from 'lucide-react'
import type { FinanceCtx } from './useFinancePage'
import { PaymentsSummary } from './PaymentsSummary'
import { PaymentsChildList } from './PaymentsChildList'

export function PaymentsSection({ ctx }: { ctx: FinanceCtx }) {
  const {
    branchFilter,
    branches,
    historyFor,
    orgId,
    receiptFor,
    refundFor,
    setBranchFilter,
    setHistoryFor,
    setInvoices,
    setReceiptFor,
    setRefundFor,
  } = ctx

  return (
    <>
      {/* ── UNIFIED PAYMENTS VIEW ──────────────────────────────────────── */}

      {branches.length > 0 && (
        <div className="mb-4 flex items-center gap-2">
          <GitBranch className="w-4 h-4 text-gray-400" />
          <span className="text-sm text-gray-500">Филиал:</span>
          <select
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            className="border border-gray-200 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400"
          >
            <option value="">Все филиалы</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>
      )}

      <PaymentsSummary ctx={ctx} />

      <PaymentsChildList ctx={ctx} />

      {receiptFor && orgId && (
        <ReceiptModal orgId={orgId} invoiceId={receiptFor} onClose={() => setReceiptFor(null)} />
      )}

      {refundFor && orgId && (
        <RefundModal
          orgId={orgId}
          invoice={refundFor}
          onClose={() => setRefundFor(null)}
          onDone={(updated) => {
            setInvoices((list) => list.map((i) => (i.id === updated.id ? { ...i, ...updated } : i)))
            setRefundFor(null)
          }}
        />
      )}

      {historyFor && orgId && (
        <InvoiceHistoryModal
          orgId={orgId}
          invoiceId={historyFor}
          onClose={() => setHistoryFor(null)}
        />
      )}
    </>
  )
}
