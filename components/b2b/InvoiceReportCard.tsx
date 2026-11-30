'use client'

import { useCallback, useEffect, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { Download, Loader2 } from 'lucide-react'
import { apiClient, ApiError, type InvoiceSourceType, type InvoiceSummary } from '@/lib/b2b/api'
import { gmvOf } from '@/lib/b2b/gmv'
import { isValidRange, presetRange, type DayRange, type PeriodPreset } from '@/lib/b2b/reportPeriod'

const SOURCE_LABELS: Record<InvoiceSourceType, string> = {
  monthly_tuition: 'sourceMonthly',
  booking: 'sourceBooking',
  course: 'sourceCourse',
  event_ticket: 'sourceEvent',
  manual: 'sourceManual',
}

type Choice = PeriodPreset | 'custom'
const PRESETS: PeriodPreset[] = ['thisMonth', 'lastMonth', 'thisQuarter', 'thisYear']

interface Props {
  orgId: string
  branchId?: string
}

/**
 * What came in, what is expected and what is overdue for a period, and a file of every
 * invoice to hand to the accountant.
 */
export function InvoiceReportCard({ orgId, branchId }: Props) {
  const t = useTranslations('b2b.pages.finance.report')
  const tf = useTranslations('b2b.pages.finance')
  const locale = useLocale()
  const [choice, setChoice] = useState<Choice>('thisMonth')
  const [custom, setCustom] = useState<DayRange>(() => presetRange('thisMonth'))
  const [basis, setBasis] = useState<'due' | 'paid'>('due')
  const [summary, setSummary] = useState<InvoiceSummary | null>(null)
  const [truncated, setTruncated] = useState(false)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)

  const range: DayRange = choice === 'custom' ? custom : presetRange(choice)
  const valid = isValidRange(range)

  const load = useCallback(async () => {
    if (!valid) return
    setLoading(true)
    setFailed(false)
    try {
      const res = await apiClient.getInvoiceSummary(orgId, {
        from: range.from,
        to: range.to,
        branchId,
      })
      setSummary(res.summary)
      setTruncated(res.truncated)
    } catch {
      setFailed(true)
    } finally {
      setLoading(false)
    }
    // The range is rebuilt each render; its two days are the real dependencies.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgId, branchId, range.from, range.to, valid])

  useEffect(() => {
    void load()
  }, [load])

  const download = async () => {
    setExporting(true)
    setExportError(null)
    try {
      const { blob, filename } = await apiClient.downloadInvoicesCsv(orgId, {
        from: range.from,
        to: range.to,
        basis,
        branchId,
        lang: locale === 'en' ? 'en' : 'ru',
      })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = filename
      document.body.appendChild(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (err) {
      setExportError(
        err instanceof ApiError && err.code === 'PERIOD_TOO_LARGE'
          ? t('tooLarge')
          : t('exportFailed')
      )
    } finally {
      setExporting(false)
    }
  }

  const money = (value: number) =>
    `${new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(value)} KGS`

  const gmv = summary ? gmvOf(summary) : { net: 0, received: 0, refunded: 0, rows: [] }

  const tiles = [
    { key: 'received', tone: 'text-emerald-700', bucket: summary?.received },
    { key: 'refunded', tone: 'text-amber-700', bucket: summary?.refunded },
    { key: 'expected', tone: 'text-gray-900', bucket: summary?.expected },
    { key: 'overdue', tone: 'text-rose-700', bucket: summary?.overdue },
  ] as const

  const chip = (active: boolean) =>
    `rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
      active
        ? 'bg-gray-900 text-white'
        : 'bg-white text-gray-600 ring-1 ring-gray-200 hover:bg-gray-50'
    }`

  return (
    <section
      aria-labelledby="invoice-report-title"
      className="mb-6 rounded-3xl border border-gray-100 bg-white p-5 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="invoice-report-title" className="text-base font-bold text-gray-900">
          {t('title')}
        </h2>
        <div role="group" aria-label={t('periodLabel')} className="flex flex-wrap gap-1.5">
          {PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              aria-pressed={choice === preset}
              onClick={() => setChoice(preset)}
              className={chip(choice === preset)}
            >
              {t(preset)}
            </button>
          ))}
          <button
            type="button"
            aria-pressed={choice === 'custom'}
            onClick={() => setChoice('custom')}
            className={chip(choice === 'custom')}
          >
            {t('custom')}
          </button>
        </div>
      </div>

      {choice === 'custom' && (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-gray-600">
          <label className="flex items-center gap-2">
            {t('from')}
            <input
              type="date"
              value={custom.from}
              onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))}
              className="rounded-lg border border-gray-200 px-2.5 py-1.5"
            />
          </label>
          <label className="flex items-center gap-2">
            {t('to')}
            <input
              type="date"
              value={custom.to}
              onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))}
              className="rounded-lg border border-gray-200 px-2.5 py-1.5"
            />
          </label>
          {!valid && (
            <span role="alert" className="text-xs text-rose-600">
              {t('invalidRange')}
            </span>
          )}
        </div>
      )}

      <dl className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-busy={loading}>
        {tiles.map(({ key, tone, bucket }) => (
          <div key={key} className="rounded-xl bg-gray-50 px-4 py-3">
            <dt className="text-xs font-semibold uppercase tracking-wider text-gray-400">
              {t(key)}
            </dt>
            <dd className={`mt-1 text-xl font-bold tabular-nums ${tone}`}>
              {loading || !bucket ? '—' : money(bucket.amount)}
            </dd>
            <dd className="mt-0.5 text-xs text-gray-500">
              {bucket && !loading ? t('invoicesCount', { count: bucket.count }) : ' '}
            </dd>
          </div>
        ))}
      </dl>
      {summary && !loading && gmv.rows.length > 0 && (
        <div className="mt-4 rounded-xl border border-gray-100 p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-sm font-semibold text-gray-900">{t('turnover')}</h3>
            <p className="text-lg font-bold tabular-nums text-gray-900">{money(gmv.net)}</p>
          </div>
          <ul className="mt-2 divide-y divide-gray-100 text-sm">
            {gmv.rows.map((row) => (
              <li key={row.source} className="flex items-center justify-between gap-3 py-1.5">
                <span className="text-gray-600">{tf(SOURCE_LABELS[row.source])}</span>
                <span className="tabular-nums text-gray-900">
                  {money(row.net)}
                  {row.refunded > 0 && (
                    <span className="ml-2 text-xs text-amber-700">
                      {t('ofWhichRefunded', { amount: money(row.refunded) })}
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-gray-400">{t('turnoverExplain')}</p>
        </div>
      )}
      <p className="mt-2 text-xs text-gray-400">{t('explain')}</p>
      {failed && (
        <p role="alert" className="mt-2 text-sm text-rose-600">
          {t('loadFailed')}
        </p>
      )}
      {truncated && (
        <p role="status" className="mt-2 text-sm text-amber-700">
          {t('truncated')}
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-gray-100 pt-4">
        <label className="flex items-center gap-2 text-sm text-gray-600">
          {t('basisLabel')}
          <select
            value={basis}
            onChange={(e) => setBasis(e.target.value === 'paid' ? 'paid' : 'due')}
            className="rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-sm"
          >
            <option value="due">{t('basisDue')}</option>
            <option value="paid">{t('basisPaid')}</option>
          </select>
        </label>
        <button
          type="button"
          onClick={() => void download()}
          disabled={!valid || exporting}
          className="inline-flex items-center gap-2 rounded-xl bg-primary-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-primary-700 disabled:opacity-50"
        >
          {exporting ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Download className="h-4 w-4" aria-hidden="true" />
          )}
          {t('download')}
        </button>
        {exportError && (
          <span role="alert" className="text-sm text-rose-600">
            {exportError}
          </span>
        )}
      </div>
    </section>
  )
}
