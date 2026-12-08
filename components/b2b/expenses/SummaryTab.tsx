'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { AlertCircle, BarChart3, Download, Loader2 } from 'lucide-react'
import { PageSpinner } from '@/components/ui/Spinner'
import { buttonClass } from '@/components/ui/Button'
import { NativeSelect } from '@/components/ui/Field'
import { EmptyState } from '@/components/ui/soft'
import {
  ApiError,
  apiClient,
  type Branch,
  type FinanceSummary,
  type SummaryChange,
} from '@/lib/b2b/api'
import { formatMoney } from '@/lib/b2b/expenseForm'
import { changeTone, formatPercent, type ChangeTone } from '@/lib/b2b/financeView'
import { isValidRange, presetRange, type DayRange, type PeriodPreset } from '@/lib/b2b/reportPeriod'
import { CategoryBars, MethodBars, MonthlyChart } from './SummaryCharts'
import { SummaryStatements } from './SummaryStatements'
import { EXPENSE_PERIODS } from './useExpenses'

type Choice = PeriodPreset | 'custom'

interface Props {
  orgId: string
  branches: Branch[]
  branchFilter: string
  onBranchChange: (branchId: string) => void
}

const CHANGE_TONE: Record<ChangeTone, string> = {
  good: 'bg-emerald-50 text-emerald-700',
  bad: 'bg-rose-50 text-rose-700',
  flat: 'bg-gray-100 text-gray-600',
}

/** How a number moved against the period before it: a percent, or the sum when there is no percent. */
function Delta({
  change,
  higherIsBetter,
  currency,
}: {
  change: SummaryChange
  higherIsBetter: boolean
  currency: string
}) {
  const t = useTranslations('b2b.pages.finance.expenses.summary')
  const locale = useLocale()
  if (change.amount === 0) return null
  const text =
    change.percent === null
      ? `${change.amount > 0 ? '+' : ''}${formatMoney(change.amount, locale, currency)}`
      : formatPercent(change.percent, locale)
  return (
    <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gray-500">
      <span
        className={`rounded-full px-2 py-0.5 font-semibold ${CHANGE_TONE[changeTone(change.amount, higherIsBetter)]}`}
      >
        {text}
      </span>
      {change.percent === null ? t('noPrevious') : t('vsPrevious')}
    </p>
  )
}

export function SummaryTab({ orgId, branches, branchFilter, onBranchChange }: Props) {
  const t = useTranslations('b2b.pages.finance.expenses.summary')
  const te = useTranslations('b2b.pages.finance.expenses')
  const locale = useLocale()
  const [choice, setChoice] = useState<Choice>('thisMonth')
  const [custom, setCustom] = useState<DayRange>(() => presetRange('thisMonth'))
  const [summary, setSummary] = useState<FinanceSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<'load' | 'large' | null>(null)
  const [exporting, setExporting] = useState<'csv' | 'xlsx' | 'journal' | null>(null)
  const [exportFailed, setExportFailed] = useState(false)
  const latest = useRef(0)

  const range: DayRange = choice === 'custom' ? custom : presetRange(choice)
  const valid = isValidRange(range)

  const load = useCallback(async () => {
    if (!valid) return
    const mine = ++latest.current
    setLoading(true)
    setError(null)
    try {
      const result = await apiClient.getFinanceSummary(orgId, {
        from: range.from,
        to: range.to,
        branchId: branchFilter || undefined,
      })
      if (mine === latest.current) setSummary(result)
    } catch (err) {
      if (mine === latest.current) {
        setError(err instanceof ApiError && err.code === 'PERIOD_TOO_LARGE' ? 'large' : 'load')
      }
    } finally {
      if (mine === latest.current) setLoading(false)
    }
    // The range is rebuilt each render; its two days are the real dependencies.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgId, branchFilter, range.from, range.to, valid])

  useEffect(() => {
    void load()
  }, [load])

  const download = async (format: 'csv' | 'xlsx' | 'journal') => {
    setExporting(format)
    setExportFailed(false)
    try {
      const common = {
        from: range.from,
        to: range.to,
        branchId: branchFilter || undefined,
        lang: locale === 'en' ? ('en' as const) : ('ru' as const),
      }
      const { blob, filename } =
        format === 'journal'
          ? await apiClient.downloadPaymentsJournal(orgId, common)
          : await apiClient.downloadExpensesExport(orgId, { ...common, format })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = filename
      document.body.appendChild(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch {
      setExportFailed(true)
    } finally {
      setExporting(null)
    }
  }

  const chip = (active: boolean) =>
    `min-h-[40px] rounded-full px-3.5 py-2 text-sm font-medium transition-colors sm:min-h-0 sm:py-1.5 ${
      active
        ? 'bg-gray-900 text-white'
        : 'bg-white text-gray-600 ring-1 ring-gray-200 hover:bg-gray-50'
    }`
  const dateInput =
    'rounded-xl border border-gray-200 px-3 py-1.5 text-sm focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-400'

  const currency = 'KGS'
  const empty =
    summary &&
    summary.current.income.received === 0 &&
    summary.current.income.refunded === 0 &&
    summary.current.expenses.count === 0

  const cards = summary
    ? ([
        {
          key: 'income',
          value: summary.current.income.net,
          change: summary.change.income,
          higherIsBetter: true,
          hint: t('hints.income'),
        },
        {
          key: 'expenses',
          value: summary.current.expenses.total,
          change: summary.change.expenses,
          higherIsBetter: false,
          hint: te('count', { count: summary.current.expenses.count }),
        },
        {
          key: 'profit',
          value: summary.current.operatingProfit,
          change: summary.change.operatingProfit,
          higherIsBetter: true,
          hint: t('hints.profit'),
        },
        {
          key: 'cashflow',
          value: summary.current.netCashFlow,
          change: summary.change.netCashFlow,
          higherIsBetter: true,
          hint: t('hints.cashflow'),
        },
      ] as const)
    : []

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <div role="group" aria-label={te('period.thisMonth')} className="flex flex-wrap gap-1.5">
          {EXPENSE_PERIODS.map((preset) => (
            <button
              key={preset}
              type="button"
              aria-pressed={choice === preset}
              onClick={() => setChoice(preset)}
              className={chip(choice === preset)}
            >
              {te(`period.${preset}`)}
            </button>
          ))}
          <button
            type="button"
            aria-pressed={choice === 'custom'}
            onClick={() => setChoice('custom')}
            className={chip(choice === 'custom')}
          >
            {t('statements.period')}
          </button>
        </div>
        {choice === 'custom' && (
          <div className="flex items-center gap-2">
            <input
              type="date"
              aria-label={t('statements.period')}
              value={custom.from}
              max={custom.to}
              onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))}
              className={dateInput}
            />
            <span className="text-gray-400">–</span>
            <input
              type="date"
              aria-label={t('statements.period')}
              value={custom.to}
              min={custom.from}
              onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))}
              className={dateInput}
            />
          </div>
        )}
        {branches.length > 1 && (
          <NativeSelect
            value={branchFilter}
            onChange={(e) => onBranchChange(e.target.value)}
            aria-label={te('branch')}
            className="!w-auto !py-2"
          >
            <option value="">{te('allBranches')}</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </NativeSelect>
        )}
        <div className="ml-auto flex flex-wrap items-center gap-2 max-sm:ml-0 max-sm:w-full">
          <span className="text-sm text-gray-500 max-sm:w-full">{t('export')}:</span>
          {(['xlsx', 'csv', 'journal'] as const).map((format) => (
            <button
              key={format}
              type="button"
              disabled={!valid || exporting !== null}
              onClick={() => void download(format)}
              className={`${buttonClass('secondary')} whitespace-nowrap max-sm:flex-auto max-sm:justify-center`}
            >
              {exporting === format ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="h-4 w-4" aria-hidden="true" />
              )}
              {t(format === 'xlsx' ? 'excel' : format === 'csv' ? 'csv' : 'journal')}
            </button>
          ))}
        </div>
      </div>

      {exportFailed && (
        <p role="alert" className="rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {t('exportFailed')}
        </p>
      )}

      {loading && !summary ? (
        <PageSpinner />
      ) : error ? (
        <div className="flex items-center gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="flex-1">{error === 'large' ? t('tooLarge') : t('loadFailed')}</span>
          {error === 'load' && (
            <button type="button" onClick={() => void load()} className="font-semibold underline">
              {t('retry')}
            </button>
          )}
        </div>
      ) : summary && empty ? (
        <EmptyState icon={BarChart3} tone="sky" title={t('emptyTitle')} hint={t('emptyHint')} />
      ) : summary ? (
        <div className={loading ? 'space-y-5 opacity-60 transition-opacity' : 'space-y-5'}>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {cards.map((card) => (
              <div
                key={card.key}
                className="rounded-3xl border border-gray-100 bg-white p-5 shadow-sm"
              >
                <p className="text-xs font-medium text-gray-500">{t(`cards.${card.key}`)}</p>
                <p
                  className={`mt-1 text-2xl font-bold tabular-nums ${
                    (card.key === 'profit' || card.key === 'cashflow') && card.value < 0
                      ? 'text-rose-700'
                      : 'text-gray-900'
                  }`}
                >
                  {formatMoney(card.value, locale, currency)}
                </p>
                <p className="mt-1 text-xs text-gray-400">{card.hint}</p>
                <Delta
                  change={card.change}
                  higherIsBetter={card.higherIsBetter}
                  currency={currency}
                />
              </div>
            ))}
          </div>

          <MethodBars income={summary.current.income} currency={currency} />
          {summary.byMonth.length >= 2 && (
            <MonthlyChart months={summary.byMonth} currency={currency} />
          )}
          <CategoryBars categories={summary.byCategory} currency={currency} />
          <SummaryStatements summary={summary} />
          <p className="text-xs leading-relaxed text-gray-400">{t('basis')}</p>
        </div>
      ) : null}
    </div>
  )
}
