'use client'

import { useCallback, useEffect, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { AlertTriangle, CheckCircle2, History, Loader2, RefreshCw } from 'lucide-react'
import {
  apiClient,
  type PaymentIncident,
  type PaymentIncidentKind,
  type ReconciliationOverview,
} from '@/lib/b2b/api'

const KIND_KEYS: Record<PaymentIncidentKind, string> = {
  paid_not_confirmed: 'kindPaidNotConfirmed',
  payment_link_dead: 'kindLinkDead',
  unknown_at_provider: 'kindUnknown',
  invoice_not_found: 'kindInvoiceNotFound',
  unmatched_payment: 'kindUnmatched',
  booking_invoice_failed: 'kindBookingInvoiceFailed',
  booking_paid_after_release: 'kindBookingPaidAfterRelease',
}

interface Props {
  orgId: string
  /** opens the history of an invoice */
  onOpenInvoice: (invoiceId: string) => void
}

/**
 * Do our invoices agree with what the payment provider says? When the last check ran, what it
 * found (payments recovered by itself), and the problems that need a person.
 */
export function ReconciliationCard({ orgId, onOpenInvoice }: Props) {
  const t = useTranslations('b2b.pages.finance.reconciliation')
  const locale = useLocale()
  const [overview, setOverview] = useState<ReconciliationOverview | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [running, setRunning] = useState(false)
  const [message, setMessage] = useState<{ text: string; tone: 'ok' | 'bad' } | null>(null)
  const [closing, setClosing] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      setOverview(await apiClient.getReconciliation(orgId))
      setLoadFailed(false)
    } catch {
      setLoadFailed(true)
    }
  }, [orgId])

  useEffect(() => {
    void load()
  }, [load])

  const check = async () => {
    setRunning(true)
    setMessage(null)
    try {
      const run = await apiClient.reconcileNow(orgId)
      if (run.providerConfigured === false) {
        setMessage({ text: t('notConnected'), tone: 'bad' })
      } else {
        setMessage({
          text:
            run.healed > 0
              ? t('doneRecovered', { count: run.healed })
              : t('doneAllGood', { count: run.checked }),
          tone: 'ok',
        })
      }
      await load()
    } catch {
      setMessage({ text: t('checkFailed'), tone: 'bad' })
    } finally {
      setRunning(false)
    }
  }

  const resolve = async (incident: PaymentIncident) => {
    setClosing(incident.id)
    try {
      await apiClient.resolvePaymentIncident(orgId, incident.id)
      setOverview((o) =>
        o ? { ...o, incidents: o.incidents.filter((i) => i.id !== incident.id) } : o
      )
    } catch {
      setMessage({ text: t('resolveFailed'), tone: 'bad' })
    } finally {
      setClosing(null)
    }
  }

  const lastRun = overview?.lastRun
  const when = lastRun?.at
    ? new Intl.DateTimeFormat(locale, {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(lastRun.at))
    : null
  const incidents = overview?.incidents ?? []

  return (
    <section
      aria-labelledby="reconciliation-title"
      className="mb-6 rounded-3xl border border-gray-100 bg-white p-5 shadow-sm"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="reconciliation-title" className="text-base font-bold text-gray-900">
            {t('title')}
          </h2>
          <p className="mt-0.5 text-sm text-gray-500">
            {loadFailed
              ? t('loadFailed')
              : lastRun && when
                ? t('lastCheck', { when, checked: lastRun.checked })
                : t('neverChecked')}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void check()}
          disabled={running}
          className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-60"
        >
          {running ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
          )}
          {t('checkNow')}
        </button>
      </div>

      {message && (
        <p
          role="status"
          className={`mt-3 flex items-center gap-2 text-sm ${message.tone === 'ok' ? 'text-emerald-700' : 'text-rose-600'}`}
        >
          {message.tone === 'ok' ? (
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          ) : (
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
          )}
          {message.text}
        </p>
      )}

      {lastRun && lastRun.healed > 0 && (
        <p className="mt-3 text-sm text-emerald-700">
          {t('recoveredLast', { count: lastRun.healed })}
        </p>
      )}

      {incidents.length > 0 ? (
        <div className="mt-4">
          <h3 className="text-sm font-semibold text-gray-900">
            {t('needsAttention', { count: incidents.length })}
          </h3>
          <ul className="mt-2 divide-y divide-gray-100 rounded-xl border border-gray-100">
            {incidents.map((incident) => (
              <li key={incident.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" aria-hidden="true" />
                <p className="min-w-0 flex-1 text-sm text-gray-700">
                  {t(KIND_KEYS[incident.kind])}
                </p>
                {incident.invoiceId && (
                  <button
                    type="button"
                    onClick={() => onOpenInvoice(incident.invoiceId)}
                    className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-50"
                  >
                    <History className="h-3.5 w-3.5" aria-hidden="true" />
                    {t('openInvoice')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void resolve(incident)}
                  disabled={closing === incident.id}
                  className="rounded-lg bg-gray-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-black disabled:opacity-50"
                >
                  {t('markResolved')}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        lastRun && (
          <p className="mt-3 flex items-center gap-2 text-sm text-gray-500">
            <CheckCircle2 className="h-4 w-4 text-emerald-500" aria-hidden="true" />
            {t('nothingOpen')}
          </p>
        )
      )}
      <p className="mt-3 text-xs text-gray-400">{t('explain')}</p>
    </section>
  )
}
