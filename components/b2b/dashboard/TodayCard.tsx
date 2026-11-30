'use client'

import { Link } from '@/i18n/navigation'
import { useTranslations } from 'next-intl'
import { CalendarCheck2, CalendarDays } from 'lucide-react'
import type { BookingFacts } from '@/lib/b2b/dashboardRules'

export interface TodayRow extends BookingFacts {
  /** who the appointment is for, when we know */
  who: string
}

/** Today's appointments in time order: when, who, and whether it is confirmed. */
export function TodayCard({ rows, allHref }: { rows: TodayRow[]; allHref: string }) {
  const t = useTranslations('b2b.pages.dashboard')

  return (
    <section
      aria-labelledby="today-title"
      className="flex flex-col rounded-3xl border border-gray-100 bg-white shadow-sm"
    >
      <div className="flex items-center justify-between gap-3 px-5 pt-5 sm:px-6">
        <h2
          id="today-title"
          className="flex items-center gap-2.5 text-base font-bold text-gray-900"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary-100">
            <CalendarDays className="h-5 w-5 text-primary-600" aria-hidden="true" />
          </span>
          {t('todayTitle')}
        </h2>
        <Link
          href={allHref}
          className="text-xs font-semibold text-primary-600 hover:text-primary-700"
        >
          {t('todayAll')}
        </Link>
      </div>

      {rows.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center px-5 py-10 text-center sm:px-6">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100">
            <CalendarCheck2 className="h-7 w-7 text-emerald-600" aria-hidden="true" />
          </span>
          <p className="mt-3 text-sm font-semibold text-gray-900">{t('todayEmpty')}</p>
          <p className="mx-auto mt-1 max-w-xs text-xs text-gray-500">{t('todayEmptyDetail')}</p>
        </div>
      ) : (
        <ul className="mt-3 space-y-2 px-4 pb-4 sm:px-5">
          {rows.map((row) => {
            const confirmed = row.status === 'confirmed'
            return (
              <li key={row.id}>
                <Link
                  href={allHref}
                  className="flex items-center gap-3.5 rounded-2xl bg-gray-50/70 px-3.5 py-3 transition-colors hover:bg-primary-50/60"
                >
                  <span
                    className={`h-10 w-1.5 shrink-0 rounded-full ${confirmed ? 'bg-emerald-400' : 'bg-amber-400'}`}
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold tabular-nums text-gray-900">
                      {row.startTime} – {row.endTime}
                    </span>
                    <span className="block truncate text-xs text-gray-500">{row.who}</span>
                  </span>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${
                      confirmed ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'
                    }`}
                  >
                    {confirmed ? t('todayConfirmed') : t('todayWaiting')}
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
