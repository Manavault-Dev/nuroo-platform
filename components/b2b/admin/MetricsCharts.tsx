'use client'

import type { ReactNode } from 'react'
import { niceMax } from '@/lib/b2b/financeView'
import type { Bucket } from '@/lib/b2b/adminMetrics'
import type { Cohort, WeekPoint } from '@/components/b2b/admin/metricsTypes'

export const card = 'rounded-2xl border border-gray-100 bg-white p-5 shadow-sm'

const shortDay = (day: string, withYear = false) =>
  new Date(`${day}T00:00:00`).toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'short',
    ...(withYear ? { year: 'numeric' } : {}),
  })

export function bucketLabel(key: string, bucket: Bucket): string {
  if (bucket === 'month') {
    return new Date(`${key}T00:00:00`).toLocaleDateString('ru-RU', {
      month: 'short',
      year: '2-digit',
    })
  }
  return bucket === 'week' ? `с ${shortDay(key)}` : shortDay(key)
}

export interface Series {
  label: string
  /** Tailwind background class of the bars and the legend. */
  color: string
}

/**
 * Stacked bars, one per day, week or month. The scale is labelled at 0, the middle and the
 * top; every bar carries its exact numbers in its tooltip and the chart in its description.
 */
export function StackedBars({
  title,
  hint,
  series,
  bars,
  format = (n) => String(n),
}: {
  title: string
  hint?: ReactNode
  series: Series[]
  bars: { key: string; label: string; values: number[] }[]
  format?: (n: number) => string
}) {
  const top = niceMax(Math.max(1, ...bars.map((b) => b.values.reduce((s, v) => s + v, 0))))
  const description = bars
    .map(
      (b) => `${b.label}: ${b.values.map((v, i) => `${series[i].label} ${format(v)}`).join(', ')}`
    )
    .join('; ')
  const dense = bars.length > 20

  return (
    <section className={card}>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div>
          <h2 className="text-base font-bold text-gray-900">{title}</h2>
          {hint && <p className="mt-0.5 text-xs text-gray-500">{hint}</p>}
        </div>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500">
          {series.map((s) => (
            <li key={s.label} className="flex items-center gap-1.5">
              <span className={`h-2.5 w-2.5 rounded-sm ${s.color}`} aria-hidden="true" />
              {s.label}
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-4 flex gap-2" role="img" aria-label={description}>
        <div className="flex h-40 flex-col justify-between text-right text-[11px] tabular-nums text-gray-400">
          <span>{format(top)}</span>
          <span>{format(top / 2)}</span>
          <span>0</span>
        </div>
        <div className="min-w-0 flex-1 overflow-x-auto">
          <div
            className={`relative flex h-40 items-end border-b border-gray-200 ${dense ? 'gap-px' : 'gap-1.5'}`}
            style={{ minWidth: dense ? `${bars.length * 9}px` : undefined }}
          >
            <div className="pointer-events-none absolute inset-x-0 top-0 border-t border-dashed border-gray-100" />
            <div className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-gray-100" />
            {bars.map((b) => (
              <div
                key={b.key}
                title={`${b.label}\n${b.values.map((v, i) => `${series[i].label}: ${format(v)}`).join('\n')}`}
                className="relative flex h-full min-w-[6px] flex-1 flex-col-reverse"
              >
                {b.values.map((v, i) =>
                  v > 0 ? (
                    <div
                      key={series[i].label}
                      className={`${series[i].color} ${i === b.values.length - 1 || b.values.slice(i + 1).every((x) => x === 0) ? 'rounded-t-sm' : ''}`}
                      style={{ height: `${(v / top) * 100}%` }}
                    />
                  ) : null
                )}
              </div>
            ))}
          </div>
          <div
            className={`mt-1.5 flex text-[11px] text-gray-400 ${dense ? 'gap-px' : 'gap-1.5'}`}
            style={{ minWidth: dense ? `${bars.length * 9}px` : undefined }}
            aria-hidden="true"
          >
            {bars.map((b, i) =>
              dense ? (
                // with many bars only every few carry a label, free to run over its neighbours
                <span key={b.key} className="relative h-4 min-w-[6px] flex-1">
                  {i % Math.ceil(bars.length / 5) === 0 && (
                    <span className="absolute left-0 whitespace-nowrap">{b.label}</span>
                  )}
                </span>
              ) : (
                <span key={b.key} className="min-w-[6px] flex-1 text-center leading-tight">
                  {b.label}
                </span>
              )
            )}
          </div>
        </div>
      </div>
    </section>
  )
}

function Growth({ pct }: { pct: number | null }) {
  if (pct === null) return <span className="text-gray-300">—</span>
  const tone = pct > 0 ? 'text-emerald-600' : pct < 0 ? 'text-red-600' : 'text-gray-400'
  return <span className={tone}>{pct > 0 ? `+${pct}` : pct}%</span>
}

/** The last twelve weeks, newest first: the table for a weekly investor update. */
export function WeeklyTable({ weeks }: { weeks: WeekPoint[] }) {
  const th = 'px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-gray-400'
  const td = 'px-3 py-2.5 tabular-nums'
  return (
    <section className={card}>
      <h2 className="text-base font-bold text-gray-900">По неделям</h2>
      <p className="mt-0.5 text-xs text-gray-500">
        Двенадцать недель до конца периода. Рост — к предыдущей неделе.
      </p>
      <div className="-mx-5 mt-3 overflow-x-auto">
        <table className="w-full min-w-[560px] text-sm">
          <thead className="border-b border-gray-100">
            <tr>
              <th className={`${th} pl-5`}>Неделя</th>
              <th className={`${th} text-right`}>Регистрации</th>
              <th className={`${th} text-right`}>Рост</th>
              <th className={`${th} text-right`}>Новые орг.</th>
              <th className={`${th} text-right`}>Активные родители</th>
              <th className={`${th} pr-5 text-right`}>Активные сотрудники</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {[...weeks].reverse().map((w) => (
              <tr key={w.week}>
                <td className={`${td} whitespace-nowrap pl-5 text-gray-700`}>
                  с {shortDay(w.week)}
                </td>
                <td className={`${td} text-right font-semibold text-gray-900`}>{w.signups}</td>
                <td className={`${td} text-right`}>
                  <Growth pct={w.signupGrowthPct} />
                </td>
                <td className={`${td} text-right text-gray-700`}>{w.newOrgs}</td>
                <td className={`${td} text-right text-gray-700`}>{w.activeParents}</td>
                <td className={`${td} pr-5 text-right text-gray-700`}>{w.activeStaff}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

/** The darker the cell, the more of the cohort came back that week. */
function shade(pct: number): string {
  if (pct >= 60) return 'bg-primary-800 text-white'
  if (pct >= 40) return 'bg-primary-700 text-white'
  if (pct >= 25) return 'bg-primary-200 text-primary-900'
  if (pct >= 10) return 'bg-primary-100 text-primary-900'
  if (pct > 0) return 'bg-primary-50 text-primary-800'
  return 'bg-gray-50 text-gray-400'
}

export function RetentionTable({ cohorts }: { cohorts: Cohort[] }) {
  const weeks = cohorts[0]?.weeks.length ?? 0
  return (
    <section className={card}>
      <h2 className="text-base font-bold text-gray-900">Удержание родителей</h2>
      <p className="mt-0.5 text-xs text-gray-500">
        Строка — родители, зарегистрированные в эту неделю. Клетка — какая их доля совершила
        полезное действие через столько недель.
      </p>
      <div className="-mx-5 mt-3 overflow-x-auto px-5">
        <table className="w-full min-w-[620px] border-separate border-spacing-1 text-sm">
          <thead>
            <tr className="text-xs text-gray-400">
              <th className="text-left font-semibold">Неделя</th>
              <th className="text-right font-semibold">Родителей</th>
              {Array.from({ length: weeks }, (_, k) => (
                <th key={k} className="w-14 text-center font-semibold">
                  {k === 0 ? 'Неделя 0' : `+${k}`}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[...cohorts].reverse().map((c) => (
              <tr key={c.week}>
                <td className="whitespace-nowrap pr-2 text-gray-700">с {shortDay(c.week)}</td>
                <td className="pr-2 text-right tabular-nums text-gray-900">{c.size}</td>
                {c.weeks.map((pct, k) => (
                  <td
                    key={k}
                    className={`h-9 rounded-md text-center text-xs font-semibold tabular-nums ${
                      pct === null ? '' : shade(pct)
                    }`}
                  >
                    {pct === null ? '' : `${pct}%`}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
