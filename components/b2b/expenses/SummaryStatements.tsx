'use client'

import { useLocale, useTranslations } from 'next-intl'
import { INCOME_METHODS, type FinanceSummary } from '@/lib/b2b/api'
import { formatDay, formatMoney } from '@/lib/b2b/expenseForm'

interface Line {
  label: string
  now: number
  before: number
  /** a total: set in bold */
  strong?: boolean
  /** shown for information, not part of the result above it */
  muted?: boolean
  /** colour by sign: a loss is red, a profit green */
  signed?: boolean
}

function Statement({
  title,
  lines,
  summary,
}: {
  title: string
  lines: Line[]
  summary: FinanceSummary
}) {
  const t = useTranslations('b2b.pages.finance.expenses.summary.statements')
  const locale = useLocale()
  const money = (v: number) => formatMoney(v, locale, 'KGS')
  const range = (from: string, to: string) =>
    `${formatDay(from, locale)} – ${formatDay(to, locale)}`
  const tone = (line: Line, v: number) =>
    line.signed ? (v < 0 ? 'text-rose-700' : v > 0 ? 'text-emerald-700' : '') : ''

  return (
    <section className="rounded-3xl border border-gray-100 bg-white p-5 shadow-sm">
      <h3 className="text-base font-bold text-gray-900">{title}</h3>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[26rem] text-sm">
          <thead>
            <tr className="text-left text-xs text-gray-500">
              <th scope="col" className="pb-2 pr-3 font-medium">
                {t('indicator')}
              </th>
              <th scope="col" className="pb-2 pr-3 text-right font-medium">
                {range(summary.current.from, summary.current.to)}
              </th>
              <th scope="col" className="pb-2 text-right font-medium">
                {range(summary.previous.from, summary.previous.to)}
              </th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line) => (
              <tr
                key={line.label}
                className={`border-t border-gray-100 ${line.strong ? 'font-bold text-gray-900' : line.muted ? 'text-gray-400' : 'text-gray-700'}`}
              >
                <th
                  scope="row"
                  className={`py-2 pr-3 text-left ${line.strong ? 'font-bold' : 'font-normal'} ${line.muted ? 'pl-4 text-xs' : ''}`}
                >
                  {line.label}
                </th>
                <td
                  className={`whitespace-nowrap py-2 pr-3 text-right tabular-nums ${tone(line, line.now)}`}
                >
                  {money(line.now)}
                </td>
                <td className="whitespace-nowrap py-2 text-right tabular-nums text-gray-500">
                  {money(line.before)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

/** The two statements an accountant asks for, from the same numbers as the cards above them. */
export function SummaryStatements({ summary }: { summary: FinanceSummary }) {
  const t = useTranslations('b2b.pages.finance.expenses.summary.statements')
  const tm = useTranslations('b2b.pages.finance.expenses.summary')
  const c = summary.current
  const p = summary.previous

  // how it came in: a line for each way that was used in either period
  const byMethod: Line[] = INCOME_METHODS.filter(
    (m) => c.income.byMethod[m] !== 0 || p.income.byMethod[m] !== 0
  ).map((m) => ({
    label: `${t('ofWhich')}: ${tm(`methods.${m}`)}`,
    now: c.income.byMethod[m],
    before: p.income.byMethod[m],
    muted: true,
  }))

  const pnl: Line[] = [
    { label: t('received'), now: c.income.received, before: p.income.received },
    ...byMethod,
    { label: t('refunded'), now: -c.income.refunded, before: -p.income.refunded },
    { label: t('revenue'), now: c.income.net, before: p.income.net, strong: true },
    { label: t('operating'), now: -c.expenses.operating, before: -p.expenses.operating },
    {
      label: t('operatingProfit'),
      now: c.operatingProfit,
      before: p.operatingProfit,
      strong: true,
      signed: true,
    },
    { label: t('capital'), now: -c.expenses.capital, before: -p.expenses.capital, muted: true },
  ]
  const cashflow: Line[] = [
    { label: t('inflow'), now: c.income.net, before: p.income.net },
    ...byMethod,
    { label: t('outOperating'), now: -c.expenses.operating, before: -p.expenses.operating },
    { label: t('outCapital'), now: -c.expenses.capital, before: -p.expenses.capital },
    {
      label: t('netCashFlow'),
      now: c.netCashFlow,
      before: p.netCashFlow,
      strong: true,
      signed: true,
    },
  ]

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Statement title={t('pnl')} lines={pnl} summary={summary} />
      <Statement title={t('cashflow')} lines={cashflow} summary={summary} />
    </div>
  )
}
