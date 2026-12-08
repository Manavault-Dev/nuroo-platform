'use client'

import { useState } from 'react'
import { Loader2, Pencil, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { ConfirmModal } from '@/components/ui/ConfirmModal'
import { formatMoney } from '@/lib/b2b/expenseForm'
import { monthLabel } from '@/lib/b2b/financeView'
import { PeriodPicker, type PeriodChoice } from '@/components/b2b/admin/PeriodPicker'
import { StackedBars, card } from '@/components/b2b/admin/MetricsCharts'
import { RevenueEntryModal } from '@/components/b2b/admin/RevenueEntryModal'
import {
  METHOD_LABEL,
  type DayRange,
  type RevenueEntry,
  type RevenueResponse,
} from '@/components/b2b/admin/metricsTypes'

const money = (value: number, currency: string) => formatMoney(value, 'ru-RU', currency)
const day = (d: string) =>
  new Date(`${d}T00:00:00`).toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })

function coverage(e: RevenueEntry): string {
  const first = monthLabel(e.periodStart, 'ru-RU')
  if (e.months === 1) return `за ${first}`
  return `за ${e.months} мес. с ${first}`
}

interface Props {
  choice: PeriodChoice
  range: DayRange
  onPeriodChange: (choice: PeriodChoice, range: DayRange) => void
  data: RevenueResponse | null
  loading: boolean
  error: string | null
  onRetry: () => void
  /** Load again after an entry was saved or removed. */
  onChanged: () => void
  onDelete: (entry: RevenueEntry) => Promise<void>
}

/**
 * Every payment Nuroo received: Finik plan payments on their own, cash and bank transfers
 * written down here. Totals, recurring revenue by month and the list for the period.
 */
export function RevenueView({
  choice,
  range,
  onPeriodChange,
  data,
  loading,
  error,
  onRetry,
  onChanged,
  onDelete,
}: Props) {
  const [editing, setEditing] = useState<RevenueEntry | 'new' | null>(null)
  const [removing, setRemoving] = useState<RevenueEntry | null>(null)
  const [busy, setBusy] = useState(false)
  const [removeError, setRemoveError] = useState<string | null>(null)
  const report = data?.report
  const currencies = report?.totals.map((t) => t.currency) ?? []

  const remove = async () => {
    if (!removing) return
    setBusy(true)
    setRemoveError(null)
    try {
      await onDelete(removing)
      setRemoving(null)
    } catch (err) {
      setRemoveError(err instanceof Error ? err.message : 'Не удалось удалить')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="w-full space-y-6 p-4 sm:p-6 lg:p-8">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Доходы</h1>
          <p className="mt-0.5 text-sm text-gray-500">
            Оплаты через Finik появляются сами. Наличные и переводы запишите здесь — они попадут в
            метрики и отчёт.
          </p>
        </div>
        <Button
          onClick={() => setEditing('new')}
          disabled={!data}
          className="max-sm:w-full max-sm:justify-center"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Записать поступление
        </Button>
      </header>

      <PeriodPicker choice={choice} range={range} onChange={onPeriodChange} />

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-red-100 bg-red-50 p-4 text-sm text-red-700"
        >
          {error}{' '}
          <button type="button" onClick={onRetry} className="font-semibold underline">
            Повторить
          </button>
        </div>
      )}

      {!report && !error && (
        <div className="flex min-h-[30vh] items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-gray-400" aria-label="Загрузка" />
        </div>
      )}

      {report && (
        <div className={`space-y-6 transition-opacity ${loading ? 'opacity-60' : ''}`}>
          {report.totals.length > 0 && (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {report.totals.map((t) => (
                <section key={t.currency} className={card}>
                  <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">
                    {t.currency}
                  </p>
                  <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-3">
                    {[
                      ['Получено за период', money(t.received, t.currency)],
                      ['Всего', money(t.allTime, t.currency)],
                      ['MRR', money(t.mrr, t.currency)],
                      ['ARR', money(t.arr, t.currency)],
                    ].map(([label, value]) => (
                      <div key={label}>
                        <dt className="text-xs text-gray-500">{label}</dt>
                        <dd className="break-words text-lg font-bold tabular-nums text-gray-900">
                          {value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </section>
              ))}
            </div>
          )}

          {currencies.map((currency) => {
            const months = report.byMonth.filter((m) => m.currency === currency)
            if (months.length < 2) return null
            return (
              <StackedBars
                key={currency}
                title={`Доход по месяцам, ${currency}`}
                hint="Оплата за несколько месяцев делится на эти месяцы — так считается MRR"
                series={[{ label: 'Доход месяца', color: 'bg-emerald-500' }]}
                bars={months.map((m) => ({
                  key: m.month,
                  label: monthLabel(m.month, 'ru-RU'),
                  values: [m.recognized],
                }))}
                format={(n) =>
                  new Intl.NumberFormat('ru-RU', {
                    notation: 'compact',
                    maximumFractionDigits: 1,
                  }).format(n)
                }
              />
            )
          })}

          {report.byMethod.length > 0 && (
            <section className={card}>
              <h2 className="text-base font-bold text-gray-900">По способу оплаты</h2>
              <ul className="mt-3 divide-y divide-gray-50">
                {report.byMethod.map((m) => (
                  <li
                    key={`${m.method}-${m.currency}`}
                    className="flex items-baseline justify-between gap-3 py-2 text-sm"
                  >
                    <span className="text-gray-700">
                      {METHOD_LABEL[m.method]}{' '}
                      <span className="text-xs text-gray-400">· {m.count}</span>
                    </span>
                    <span className="font-semibold tabular-nums text-gray-900">
                      {money(m.amount, m.currency)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className={card}>
            <h2 className="text-base font-bold text-gray-900">Поступления за период</h2>
            {report.entries.length === 0 ? (
              <p className="py-8 text-center text-sm text-gray-500">
                За этот период поступлений нет.
              </p>
            ) : (
              <ul className="mt-2 divide-y divide-gray-100">
                {report.entries.map((e) => (
                  <li key={e.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
                    <div className="min-w-0 flex-1 basis-52">
                      <p className="break-words text-sm font-semibold text-gray-900">
                        {e.orgName || 'Без названия'}
                      </p>
                      <p className="text-xs text-gray-500">
                        {day(e.receivedOn)} · {METHOD_LABEL[e.method]} · {coverage(e)}
                        {e.note && <> · {e.note}</>}
                      </p>
                    </div>
                    <p className="whitespace-nowrap text-right text-sm font-bold tabular-nums text-gray-900">
                      {money(e.amount, e.currency)}
                    </p>
                    {e.source === 'finik' ? (
                      <span className="rounded-full bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-700">
                        Finik
                      </span>
                    ) : (
                      <div className="flex">
                        <button
                          type="button"
                          onClick={() => setEditing(e)}
                          aria-label={`Изменить: ${e.orgName}, ${day(e.receivedOn)}`}
                          className="rounded-lg p-2.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700 sm:p-1.5"
                        >
                          <Pencil className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setRemoving(e)}
                          aria-label={`Удалить: ${e.orgName}, ${day(e.receivedOn)}`}
                          className="rounded-lg p-2.5 text-gray-400 hover:bg-rose-50 hover:text-rose-600 sm:p-1.5"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {editing && data && (
        <RevenueEntryModal
          entry={editing === 'new' ? null : editing}
          orgs={data.orgs}
          onClose={() => setEditing(null)}
          onSaved={onChanged}
        />
      )}
      {removing && (
        <ConfirmModal
          title="Удалить поступление?"
          subtitle={`${removing.orgName} · ${money(removing.amount, removing.currency)}`}
          description={
            <>
              Оно пропадёт из метрик и отчётов. В базе запись останется с отметкой, кто и когда её
              удалил.
              {removeError && <p className="mt-2 text-red-700">{removeError}</p>}
            </>
          }
          confirmLabel="Удалить"
          cancelLabel="Отмена"
          loading={busy}
          onConfirm={() => void remove()}
          onCancel={() => setRemoving(null)}
        />
      )}
    </div>
  )
}
