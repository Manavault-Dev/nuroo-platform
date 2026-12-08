'use client'

import { useLocale, useTranslations } from 'next-intl'
import {
  INCOME_METHODS,
  type IncomeMethod,
  type IncomeTotals,
  type SummaryCategory,
  type SummaryMonth,
} from '@/lib/b2b/api'
import { formatMoney } from '@/lib/b2b/expenseForm'
import { barPercent, monthLabel, niceMax } from '@/lib/b2b/financeView'

/** Income against spending, month by month. Drawn only when there are two months or more to compare. */
export function MonthlyChart({ months, currency }: { months: SummaryMonth[]; currency: string }) {
  const t = useTranslations('b2b.pages.finance.expenses.summary.chart')
  const locale = useLocale()
  const spent = (m: SummaryMonth) => m.operating + m.capital
  const top = niceMax(Math.max(...months.map((m) => Math.max(m.income, spent(m)))))
  const compact = new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 })
  const summary = months
    .map(
      (m) =>
        `${monthLabel(m.month, locale)}: ${t('income')} ${formatMoney(m.income, locale, currency)}, ${t('expenses')} ${formatMoney(spent(m), locale, currency)}`
    )
    .join('; ')

  return (
    <section
      aria-labelledby="summary-chart-title"
      className="rounded-3xl border border-gray-100 bg-white p-5 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 id="summary-chart-title" className="text-base font-bold text-gray-900">
          {t('title')}
        </h3>
        <ul className="flex gap-4 text-xs text-gray-500">
          <li className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" aria-hidden="true" />
            {t('income')}
          </li>
          <li className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-amber-500" aria-hidden="true" />
            {t('expenses')}
          </li>
        </ul>
      </div>

      <div className="mt-4 flex gap-3" role="img" aria-label={summary}>
        <div className="flex h-44 flex-col justify-between text-right text-[11px] tabular-nums text-gray-400">
          <span>{compact.format(top)}</span>
          <span>{compact.format(top / 2)}</span>
          <span>0</span>
        </div>
        <div className="min-w-0 flex-1 overflow-x-auto">
          <div className="relative flex h-44 min-w-fit items-end gap-3 border-b border-gray-200">
            <div className="pointer-events-none absolute inset-x-0 top-0 border-t border-dashed border-gray-100" />
            <div className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-gray-100" />
            {months.map((m) => (
              <div
                key={m.month}
                className="flex h-full min-w-[3.5rem] flex-1 items-end justify-center gap-1"
              >
                <div
                  className="w-4 rounded-t bg-emerald-500 sm:w-5"
                  style={{ height: `${barPercent(m.income, top)}%` }}
                  title={`${t('income')}: ${formatMoney(m.income, locale, currency)}`}
                />
                <div
                  className="w-4 rounded-t bg-amber-500 sm:w-5"
                  style={{ height: `${barPercent(spent(m), top)}%` }}
                  title={`${t('expenses')}: ${formatMoney(spent(m), locale, currency)}`}
                />
              </div>
            ))}
          </div>
          <div className="mt-1.5 flex min-w-fit gap-3">
            {months.map((m) => (
              <span
                key={m.month}
                className="min-w-[3.5rem] flex-1 text-center text-[11px] text-gray-500"
              >
                {monthLabel(m.month, locale)}
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}

/** Where the money went: each category with its amount, its share, and a bar to compare them by eye. */
export function CategoryBars({
  categories,
  currency,
}: {
  categories: SummaryCategory[]
  currency: string
}) {
  const t = useTranslations('b2b.pages.finance.expenses.summary.categories')
  const locale = useLocale()

  return (
    <section
      aria-labelledby="summary-categories-title"
      className="rounded-3xl border border-gray-100 bg-white p-5 shadow-sm"
    >
      <h3 id="summary-categories-title" className="text-base font-bold text-gray-900">
        {t('title')}
      </h3>
      {categories.length === 0 ? (
        <p className="mt-3 text-sm text-gray-500">{t('empty')}</p>
      ) : (
        <ul className="mt-4 space-y-3.5">
          {categories.map((c) => (
            <li key={c.categoryId}>
              <div className="flex items-baseline gap-3 text-sm">
                <span
                  className="mt-1 h-2.5 w-2.5 shrink-0 self-center rounded-full"
                  style={{ backgroundColor: c.color }}
                  aria-hidden="true"
                />
                <span className="min-w-0 flex-1 truncate font-medium text-gray-900">
                  {c.name}
                  {c.kind === 'capital' && (
                    <span className="ml-2 rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                      {t('capital')}
                    </span>
                  )}
                </span>
                <span className="font-semibold tabular-nums text-gray-900">
                  {formatMoney(c.amount, locale, currency)}
                </span>
                <span className="w-12 text-right tabular-nums text-gray-500">
                  {new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(c.share)}%
                </span>
              </div>
              <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-gray-100">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${Math.max(2, c.share)}%`, backgroundColor: c.color }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

const METHOD_COLOR: Record<IncomeMethod, string> = {
  cash: '#16A34A',
  bank_transfer: '#2563EB',
  card: '#7C3AED',
  finik: '#0D9488',
  other: '#64748B',
}

/** Where the money came from: cash, transfers, cards and Finik, each with its amount and share. */
export function MethodBars({ income, currency }: { income: IncomeTotals; currency: string }) {
  const t = useTranslations('b2b.pages.finance.expenses.summary')
  const locale = useLocale()
  const rows = INCOME_METHODS.map((m) => ({ method: m, amount: income.byMethod[m] }))
    .filter((r) => r.amount > 0)
    .sort((a, b) => b.amount - a.amount)

  return (
    <section
      aria-labelledby="summary-methods-title"
      className="rounded-3xl border border-gray-100 bg-white p-5 shadow-sm"
    >
      <h3 id="summary-methods-title" className="text-base font-bold text-gray-900">
        {t('incomeByMethod')}
      </h3>
      {rows.length === 0 ? (
        <p className="mt-3 text-sm text-gray-500">{t('incomeByMethodEmpty')}</p>
      ) : (
        <ul className="mt-4 space-y-3.5">
          {rows.map(({ method, amount }) => {
            const share = income.received > 0 ? (amount / income.received) * 100 : 0
            return (
              <li key={method}>
                <div className="flex items-baseline gap-3 text-sm">
                  <span
                    className="mt-1 h-2.5 w-2.5 shrink-0 self-center rounded-full"
                    style={{ backgroundColor: METHOD_COLOR[method] }}
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1 truncate font-medium text-gray-900">
                    {t(`methods.${method}`)}
                  </span>
                  <span className="font-semibold tabular-nums text-gray-900">
                    {formatMoney(amount, locale, currency)}
                  </span>
                  <span className="w-12 text-right tabular-nums text-gray-500">
                    {new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(share)}%
                  </span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-gray-100">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.max(2, share)}%`,
                      backgroundColor: METHOD_COLOR[method],
                    }}
                  />
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
