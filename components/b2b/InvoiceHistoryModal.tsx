'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocale, useTranslations } from 'next-intl'
import { CheckCircle2, Circle, Loader2, XCircle, X } from 'lucide-react'
import { apiClient, type InvoiceEvent } from '@/lib/b2b/api'
import { describeInvoiceEvent } from '@/lib/b2b/invoiceHistory'

interface Props {
  orgId: string
  invoiceId: string
  onClose: () => void
}

/** Everything that happened to one invoice, oldest first: who did what, and when. */
export function InvoiceHistoryModal({ orgId, invoiceId, onClose }: Props) {
  const t = useTranslations('b2b.pages.finance.history')
  const locale = useLocale()
  const [events, setEvents] = useState<InvoiceEvent[] | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    apiClient
      .getInvoiceEvents(orgId, invoiceId)
      .then((list) => !cancelled && setEvents(list))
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

  const when = (iso: string) =>
    new Intl.DateTimeFormat(locale, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso))

  const status = (key: string) => (key ? t(`statuses.${key}`) : '')

  return createPortal(
    <div className="fixed inset-0 z-[110] flex items-end justify-center sm:items-center sm:p-4">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="invoice-history-title"
        className="relative flex max-h-[85vh] w-full flex-col rounded-t-3xl bg-white shadow-2xl sm:max-w-md sm:rounded-2xl"
      >
        <div className="flex items-center justify-between px-6 pb-3 pt-5">
          <h2 id="invoice-history-title" className="text-lg font-semibold text-gray-900">
            {t('title')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('close')}
            className="rounded-full p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-6">
          {failed ? (
            <p role="alert" className="py-8 text-center text-sm text-red-600">
              {t('failed')}
            </p>
          ) : events === null ? (
            <div className="flex justify-center py-10" aria-busy="true">
              <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
              <span className="sr-only">{t('loading')}</span>
            </div>
          ) : events.length === 0 ? (
            <p className="py-8 text-center text-sm text-gray-500">{t('empty')}</p>
          ) : (
            <ol className="space-y-4">
              {events.map((event) => {
                const text = describeInvoiceEvent(event)
                const Icon =
                  text.tone === 'good' ? CheckCircle2 : text.tone === 'bad' ? XCircle : Circle
                const color =
                  text.tone === 'good'
                    ? 'text-emerald-500'
                    : text.tone === 'bad'
                      ? 'text-rose-500'
                      : 'text-gray-300'
                return (
                  <li key={event.id} className="flex gap-3">
                    <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${color}`} aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-gray-900">
                        {t(text.title, {
                          from: status(String(text.values.from)),
                          to: status(String(text.values.to)),
                          amount: Number(text.values.amount).toLocaleString(locale),
                          stage: text.values.stage ? t(`stages.${text.values.stage}`) : '',
                          reason: String(text.values.reason ?? ''),
                        })}
                      </p>
                      <p className="mt-0.5 text-xs text-gray-400">
                        {when(event.at)}
                        {event.transactionId ? ` · ${t('payment')} ${event.transactionId}` : ''}
                      </p>
                    </div>
                  </li>
                )
              })}
            </ol>
          )}
        </div>
      </div>
    </div>,
    document.body
  )
}
