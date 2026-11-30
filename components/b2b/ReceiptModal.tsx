'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocale, useTranslations } from 'next-intl'
import { Loader2, Printer, X } from 'lucide-react'
import { apiClient, type InvoiceReceipt } from '@/lib/b2b/api'

interface Props {
  orgId: string
  invoiceId: string
  onClose: () => void
}

/**
 * The receipt of a paid invoice, ready to print or save as a PDF from the browser.
 * It is a confirmation of payment, not a fiscal receipt, and says so on the page.
 */
export function ReceiptModal({ orgId, invoiceId, onClose }: Props) {
  const t = useTranslations('b2b.pages.finance.receipt')
  const locale = useLocale()
  const [receipt, setReceipt] = useState<InvoiceReceipt | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    apiClient
      .getInvoiceReceipt(orgId, invoiceId)
      .then((r) => !cancelled && setReceipt(r))
      .catch(() => !cancelled && setFailed(true))
    return () => {
      cancelled = true
    }
  }, [orgId, invoiceId])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const money = (value: number) =>
    `${new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(value)} KGS`
  const day = (iso: string) =>
    new Intl.DateTimeFormat(locale, {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'Asia/Bishkek',
    }).format(new Date(iso))

  const rows: Array<[string, string]> = receipt
    ? [
        [t('number'), receipt.number],
        [t('paidOn'), receipt.paidAt ? day(receipt.paidAt) : '—'],
        [t('organization'), receipt.orgName],
        [t('payer'), receipt.parentName || '—'],
        [t('child'), receipt.childName || '—'],
        [t('for'), receipt.description],
        ...(receipt.providerPaymentId
          ? ([[t('paymentNumber'), receipt.providerPaymentId]] as Array<[string, string]>)
          : []),
      ]
    : []

  return createPortal(
    <div
      data-print-root
      className="fixed inset-0 z-[110] flex items-end justify-center sm:items-center sm:p-4"
    >
      {/* when printing, only the receipt is on the page */}
      <style>{`@media print {
        body > *:not([data-print-root]) { display: none !important; }
        [data-print-root] { position: static !important; display: block !important; padding: 0 !important; }
        [data-print-root] [data-print-hide] { display: none !important; }
        [data-print-root] [data-print-sheet] { box-shadow: none !important; max-height: none !important; width: 100% !important; max-width: 100% !important; border-radius: 0 !important; }
      }`}</style>
      <div
        data-print-hide
        className="absolute inset-0 bg-black/40"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        data-print-sheet
        role="dialog"
        aria-modal="true"
        aria-labelledby="receipt-title"
        className="relative flex max-h-[90vh] w-full flex-col rounded-t-3xl bg-white shadow-2xl sm:max-w-md sm:rounded-2xl"
      >
        <div className="flex items-center justify-between px-6 pb-2 pt-5">
          <h2 id="receipt-title" className="text-lg font-semibold text-gray-900">
            {t('title')}
          </h2>
          <button
            type="button"
            data-print-hide
            onClick={onClose}
            aria-label={t('close')}
            className="rounded-full p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-4">
          {failed ? (
            <p role="alert" className="py-8 text-center text-sm text-red-600">
              {t('failed')}
            </p>
          ) : !receipt ? (
            <div className="flex justify-center py-10" aria-busy="true">
              <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
              <span className="sr-only">{t('loading')}</span>
            </div>
          ) : (
            <>
              <p className="text-3xl font-bold tabular-nums text-gray-900">
                {money(receipt.amount)}
              </p>
              <dl className="mt-4 divide-y divide-gray-100 text-sm">
                {rows.map(([label, value]) => (
                  <div key={label} className="flex justify-between gap-4 py-2">
                    <dt className="text-gray-500">{label}</dt>
                    <dd className="break-words text-right font-medium text-gray-900">{value}</dd>
                  </div>
                ))}
              </dl>

              {receipt.refunds.length > 0 && (
                <div className="mt-4 rounded-xl bg-gray-50 p-3 text-sm">
                  <p className="font-semibold text-gray-900">{t('refunds')}</p>
                  <ul className="mt-1 space-y-0.5 text-gray-600">
                    {receipt.refunds.map((r) => (
                      <li key={r.id} className="flex justify-between gap-4">
                        <span>{day(r.at)}</span>
                        <span className="tabular-nums">− {money(r.amount)}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 flex justify-between gap-4 border-t border-gray-200 pt-2 font-semibold text-gray-900">
                    <span>{t('net')}</span>
                    <span className="tabular-nums">{money(receipt.netAmount)}</span>
                  </p>
                </div>
              )}

              <p className="mt-4 text-xs text-gray-400">{t('notFiscal')}</p>
            </>
          )}
        </div>

        <div data-print-hide className="flex gap-2 border-t border-gray-100 px-6 py-4">
          <button
            type="button"
            onClick={() => window.print()}
            disabled={!receipt}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gray-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-black disabled:opacity-50"
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            {t('print')}
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}
