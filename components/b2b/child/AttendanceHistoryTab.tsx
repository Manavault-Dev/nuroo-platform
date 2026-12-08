'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { PageSpinner } from '@/components/ui/Spinner'
import { apiClient, type ChildAttendance } from '@/lib/b2b/api'
import {
  attendanceRate,
  countStatuses,
  daysOfMonth,
  monthGrid,
  shiftMonth,
} from '@/lib/b2b/childProfile'

const CELL: Record<string, string> = {
  present: 'bg-emerald-100 text-emerald-800',
  late: 'bg-amber-100 text-amber-800',
  absent: 'bg-rose-100 text-rose-800',
  vacation: 'bg-sky-100 text-sky-800',
}
const DOT: Record<string, string> = {
  present: 'bg-emerald-400',
  late: 'bg-amber-400',
  absent: 'bg-rose-400',
  vacation: 'bg-sky-400',
}

/** Every day of a child that was marked, month by month, and how often they come. */
export function AttendanceHistoryTab({ orgId, childId }: { orgId: string; childId: string }) {
  const t = useTranslations('b2b.pages.childProfile.attendance')
  const tc = useTranslations('b2b.pages.childProfile')
  const locale = useLocale()
  const [data, setData] = useState<ChildAttendance | null>(null)
  const [failed, setFailed] = useState(false)
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7))

  const load = useCallback(async () => {
    setFailed(false)
    try {
      setData(await apiClient.getChildAttendance(orgId, childId))
    } catch {
      setFailed(true)
    }
  }, [orgId, childId])

  useEffect(() => {
    void load()
  }, [load])

  const view = useMemo(() => {
    if (!data) return null
    const inMonth = daysOfMonth(data.days, month)
    return {
      all: countStatuses(data.days),
      counts: countStatuses(inMonth),
      weeks: monthGrid(month, data.days, data.vacation),
      marked: inMonth.length,
    }
  }, [data, month])

  if (failed) {
    return (
      <p className="text-sm text-red-700">
        {tc('failed')}{' '}
        <button type="button" onClick={() => void load()} className="font-semibold underline">
          {tc('retry')}
        </button>
      </p>
    )
  }
  if (!data || !view) return <PageSpinner />

  const rate = attendanceRate(view.all)
  const monthLabel = new Date(`${month}-01T12:00:00`).toLocaleDateString(locale, {
    month: 'long',
    year: 'numeric',
  })
  // a Monday, to name the weekdays in the reader's language
  const weekdays = Array.from({ length: 7 }, (_, i) =>
    new Date(Date.UTC(2024, 0, 1 + i, 12)).toLocaleDateString(locale, {
      weekday: 'short',
      timeZone: 'UTC',
    })
  )
  const todayMonth = new Date().toISOString().slice(0, 7)

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <section className="rounded-3xl border border-gray-100 bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <button
            type="button"
            onClick={() => setMonth((m) => shiftMonth(m, -1))}
            aria-label={t('prevMonth')}
            className="rounded-xl p-2.5 text-gray-500 hover:bg-gray-100"
          >
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <h2 className="text-base font-bold first-letter:uppercase text-gray-900">{monthLabel}</h2>
          <button
            type="button"
            onClick={() => setMonth((m) => shiftMonth(m, 1))}
            disabled={month >= todayMonth}
            aria-label={t('nextMonth')}
            className="rounded-xl p-2.5 text-gray-500 hover:bg-gray-100 disabled:opacity-40"
          >
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="mx-auto grid max-w-lg grid-cols-7 gap-1.5 text-center">
          {weekdays.map((w) => (
            <span key={w} className="pb-1 text-xs font-semibold uppercase text-gray-400">
              {w}
            </span>
          ))}
          {view.weeks.flat().map((cell, i) =>
            cell ? (
              <div
                key={cell.date}
                title={cell.status ? t(`legend.${cell.status}`) : undefined}
                className={`flex aspect-square items-center justify-center rounded-xl text-sm font-semibold ${
                  cell.status ? CELL[cell.status] : 'bg-gray-50 text-gray-400'
                }`}
              >
                {cell.day}
              </div>
            ) : (
              <span key={`blank-${i}`} />
            )
          )}
        </div>

        <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500">
          {(['present', 'late', 'absent', 'vacation'] as const).map((s) => (
            <li key={s} className="flex items-center gap-1.5">
              <span className={`h-2.5 w-2.5 rounded-full ${DOT[s]}`} aria-hidden="true" />
              {t(`legend.${s}`)}
            </li>
          ))}
        </ul>
      </section>

      <aside className="space-y-4">
        <div className="rounded-3xl border border-gray-100 bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">{t('rate')}</p>
          <p className="mt-1 text-3xl font-bold tabular-nums text-gray-900">
            {rate === null ? '—' : `${rate}%`}
          </p>
          <p className="mt-0.5 text-xs text-gray-400">
            {t('rateOf', { days: view.all.present + view.all.absent + view.all.late })}
          </p>
        </div>
        <div className="rounded-3xl border border-gray-100 bg-white p-5 shadow-sm">
          <p className="mb-2 text-sm font-bold first-letter:uppercase text-gray-900">
            {monthLabel}
          </p>
          {view.marked === 0 ? (
            <p className="text-sm text-gray-400">{t('empty')}</p>
          ) : (
            <ul className="space-y-1 text-sm">
              <li className="font-semibold text-emerald-700">
                {t('month.came', { count: view.counts.present })}
              </li>
              <li className="font-semibold text-amber-700">
                {t('month.late', { count: view.counts.late })}
              </li>
              <li className="font-semibold text-rose-700">
                {t('month.absent', { count: view.counts.absent })}
              </li>
            </ul>
          )}
        </div>
        {data.days.length === 0 && <p className="text-sm text-gray-500">{t('none')}</p>}
      </aside>
    </div>
  )
}
