'use client'

import { useEffect, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { CheckCircle2, Circle, History, Loader2, XCircle } from 'lucide-react'
import { Modal, ModalBody, ModalHeader } from '@/components/ui/Modal'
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
  const methodLabel = (key: string) => (key ? t(`methods.${key}`) : '')

  return (
    <Modal onClose={onClose} labelledBy="invoice-history-title">
      <ModalHeader
        title={t('title')}
        titleId="invoice-history-title"
        icon={History}
        tone="sky"
        onClose={onClose}
        closeLabel={t('close')}
      />

      <ModalBody>
        <div className="pb-1">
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
                          // an amount that was changed by hand has amounts here, not statuses
                          from: text.title.startsWith('amountChanged')
                            ? Number(text.values.from).toLocaleString(locale)
                            : status(String(text.values.from)),
                          to: text.title.startsWith('amountChanged')
                            ? Number(text.values.to).toLocaleString(locale)
                            : status(String(text.values.to)),
                          amount: Number(text.values.amount).toLocaleString(locale),
                          stage: text.values.stage ? t(`stages.${text.values.stage}`) : '',
                          reason: String(text.values.reason ?? ''),
                          method: methodLabel(String(text.values.method ?? '')),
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
      </ModalBody>
    </Modal>
  )
}
