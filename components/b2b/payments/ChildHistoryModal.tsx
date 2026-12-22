'use client'

import { useCallback, useEffect, useId, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { CalendarPlus, History, Plus, Receipt as ReceiptIcon, Trash2, Undo2 } from 'lucide-react'
import { PageSpinner } from '@/components/ui/Spinner'
import { useAlert } from '@/components/ui/AlertDialog'
import { Modal, ModalBody, ModalFooter, ModalHeader } from '@/components/ui/Modal'
import { buttonClass } from '@/components/ui/Button'
import { InvoiceHistoryModal } from '@/components/b2b/InvoiceHistoryModal'
import { ReceiptModal } from '@/components/b2b/ReceiptModal'
import { RefundModal } from '@/components/b2b/RefundModal'
import { apiClient, type Invoice } from '@/lib/b2b/api'
import { AddChargeModal } from './AddChargeModal'
import { PastPaymentsModal } from './PastPaymentsModal'
import { formatMoney } from '@/lib/b2b/expenseForm'
import { canRefund, refundedTotal } from '@/lib/b2b/refunds'

interface Props {
  orgId: string
  childId: string
  name: string
  /** today as the server reads it */
  today: string
  /** the first month the child's plan charges, when it has a plan: months can then be marked paid */
  planFrom?: string | null
  planAmount?: number | null
  onClose: () => void
  /** something changed (a refund, a deletion): the board should be read again */
  onChanged: () => void
}

const BADGE: Record<string, string> = {
  paid: 'bg-emerald-100 text-emerald-700',
  pending: 'bg-sky-100 text-sky-700',
  upcoming: 'bg-sky-100 text-sky-700',
  overdue: 'bg-rose-100 text-rose-700',
  failed: 'bg-rose-100 text-rose-700',
  expired: 'bg-gray-100 text-gray-500',
  canceled: 'bg-gray-100 text-gray-500',
}

/**
 * Everything one child was charged and paid, month by month — and the few things done on a
 * single charge: its history, the receipt of a payment, a refund, deleting a mistaken one.
 */
export function ChildHistoryModal({
  orgId,
  childId,
  name,
  today: serverToday,
  planFrom = null,
  planAmount = null,
  onClose,
  onChanged,
}: Props) {
  const t = useTranslations('b2b.pages.finance.board.childHistory')
  const tf = useTranslations('b2b.pages.finance')
  const locale = useLocale()
  const uid = useId()
  const { confirm, alert } = useAlert()
  const [invoices, setInvoices] = useState<Invoice[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [historyFor, setHistoryFor] = useState<string | null>(null)
  const [receiptFor, setReceiptFor] = useState<string | null>(null)
  const [refundFor, setRefundFor] = useState<Invoice | null>(null)
  const [adding, setAdding] = useState(false)
  const [marking, setMarking] = useState(false)
  const money = (v: number) => formatMoney(v, locale)

  const load = useCallback(async () => {
    setFailed(false)
    try {
      const res = await apiClient.getInvoices(orgId)
      setInvoices(
        (res.invoices ?? [])
          .filter((i) => i.childId === childId)
          .sort((a, b) => b.dueDate.localeCompare(a.dueDate))
      )
    } catch {
      setFailed(true)
    }
  }, [orgId, childId])

  useEffect(() => {
    void load()
  }, [load])

  const today = serverToday
  const statusOf = (i: Invoice) =>
    i.status === 'pending' && i.dueDate < today
      ? 'overdue'
      : i.status === 'upcoming' && i.dueDate <= today
        ? 'pending'
        : i.status

  // an invoice with no money behind it, that no plan would make again, may be deleted
  const canDelete = (i: Invoice) =>
    !i.id.startsWith('fee_') &&
    i.status !== 'paid' &&
    !(i.paidAmount && i.paidAmount > 0) &&
    refundedTotal(i) === 0

  const remove = async (invoice: Invoice) => {
    const ok = await confirm(tf('deleteInvoiceConfirm', { amount: invoice.amount }), {
      title: tf('deleteInvoiceTitle'),
      confirmLabel: tf('deleteInvoice'),
    })
    if (!ok) return
    try {
      await apiClient.deleteInvoice(orgId, invoice.id)
      setInvoices((list) => (list ?? []).filter((i) => i.id !== invoice.id))
      onChanged()
    } catch {
      alert(tf('deleteInvoiceFailed'), { type: 'error' })
    }
  }

  const iconButton =
    'rounded-xl border border-gray-200 p-2 text-gray-500 transition-colors hover:bg-gray-50'

  return (
    <Modal onClose={onClose} size="lg" labelledBy={`${uid}-title`}>
      <ModalHeader
        title={t('title')}
        titleId={`${uid}-title`}
        subtitle={name}
        icon={History}
        tone="sky"
        onClose={onClose}
        closeLabel={tf('close')}
      />
      <ModalBody>
        {failed ? (
          <p className="text-sm text-red-700">
            {t('failed')}{' '}
            <button type="button" onClick={() => void load()} className="font-semibold underline">
              {t('retry')}
            </button>
          </p>
        ) : invoices === null ? (
          <PageSpinner />
        ) : invoices.length === 0 ? (
          <p className="py-6 text-center text-sm text-gray-500">{t('empty')}</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {invoices.map((invoice) => {
              const status = statusOf(invoice)
              const refunded = refundedTotal(invoice)
              return (
                <li key={invoice.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
                  <div className="min-w-0 flex-1 basis-40">
                    <p className="truncate text-sm font-semibold capitalize text-gray-900">
                      {invoice.periodStart
                        ? new Date(`${invoice.periodStart}T00:00:00`).toLocaleDateString(locale, {
                            month: 'long',
                            year: 'numeric',
                          })
                        : invoice.description}
                    </p>
                    <p className="truncate text-xs text-gray-500">
                      {t('paidOf', {
                        paid: money(
                          invoice.status === 'paid' ? invoice.amount : (invoice.paidAmount ?? 0)
                        ),
                        amount: money(invoice.amount),
                      })}
                      {refunded > 0 && ` · ${tf('refundedNote', { amount: money(refunded) })}`}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-semibold ${BADGE[status] ?? BADGE.expired}`}
                  >
                    {tf(`status${status[0].toUpperCase()}${status.slice(1)}`)}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setHistoryFor(invoice.id)}
                      aria-label={tf('historyButton')}
                      title={tf('historyButton')}
                      className={iconButton}
                    >
                      <History className="h-4 w-4" aria-hidden="true" />
                    </button>
                    {status === 'paid' && (
                      <button
                        type="button"
                        onClick={() => setReceiptFor(invoice.id)}
                        aria-label={tf('receiptButton')}
                        title={tf('receiptButton')}
                        className={iconButton}
                      >
                        <ReceiptIcon className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                    {canRefund(invoice) && (
                      <button
                        type="button"
                        onClick={() => setRefundFor(invoice)}
                        aria-label={tf('refundButton')}
                        title={tf('refundButton')}
                        className={iconButton}
                      >
                        <Undo2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                    {canDelete(invoice) && (
                      <button
                        type="button"
                        onClick={() => void remove(invoice)}
                        aria-label={tf('deleteInvoice')}
                        title={tf('deleteInvoice')}
                        className={`${iconButton} !border-red-200 !text-red-500 hover:!bg-red-50`}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </ModalBody>
      <ModalFooter>
        <button type="button" onClick={() => setAdding(true)} className={buttonClass('soft', true)}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          {t('add')}
        </button>
        {invoices && (
          <button
            type="button"
            onClick={() => setMarking(true)}
            className={buttonClass('soft', true)}
          >
            <CalendarPlus className="h-4 w-4" aria-hidden="true" />
            {t('markPast')}
          </button>
        )}
        <button type="button" onClick={onClose} className={buttonClass('secondary', true)}>
          {tf('close')}
        </button>
      </ModalFooter>

      {marking && invoices && (
        <PastPaymentsModal
          orgId={orgId}
          childId={childId}
          name={name}
          today={serverToday}
          invoices={invoices}
          planFrom={planFrom}
          planAmount={planAmount}
          onClose={() => setMarking(false)}
          onDone={() => {
            void load()
            onChanged()
          }}
        />
      )}

      {adding && (
        <AddChargeModal
          orgId={orgId}
          childId={childId}
          name={name}
          today={serverToday}
          onClose={() => setAdding(false)}
          onDone={() => {
            void load()
            onChanged()
          }}
        />
      )}

      {historyFor && (
        <InvoiceHistoryModal
          orgId={orgId}
          invoiceId={historyFor}
          onClose={() => setHistoryFor(null)}
        />
      )}
      {receiptFor && (
        <ReceiptModal orgId={orgId} invoiceId={receiptFor} onClose={() => setReceiptFor(null)} />
      )}
      {refundFor && (
        <RefundModal
          orgId={orgId}
          invoice={refundFor}
          onClose={() => setRefundFor(null)}
          onDone={(updated) => {
            setInvoices((list) =>
              (list ?? []).map((i) => (i.id === updated.id ? { ...i, ...updated } : i))
            )
            setRefundFor(null)
            onChanged()
          }}
        />
      )}
    </Modal>
  )
}
