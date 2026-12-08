'use client'

import { useLocale, useTranslations } from 'next-intl'
import { Frown, House, Meh, Smile } from 'lucide-react'
import type { ActivityDay, ChildDetail, TimelineResponse } from '@/lib/b2b/api'

const MOOD = {
  good: <Smile className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />,
  ok: <Meh className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />,
  hard: <Frown className="h-3.5 w-3.5 text-rose-500" aria-hidden="true" />,
}

function dayTone(d: ActivityDay | undefined): string {
  if (!d || d.tasksAttempted === 0) return 'bg-gray-100'
  if (d.tasksCompleted >= d.tasksAttempted) return 'bg-emerald-400'
  return d.tasksCompleted > 0 ? 'bg-teal-200' : 'bg-gray-300'
}

/** The last thirty days, oldest first, as YYYY-MM-DD in the browser's time. */
function lastDays(count: number): string[] {
  const out: string[] = []
  const d = new Date()
  for (let i = count - 1; i >= 0; i--) {
    const x = new Date(d.getFullYear(), d.getMonth(), d.getDate() - i)
    out.push(
      `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
    )
  }
  return out
}

/**
 * How the family works at home through the app: the totals, and a strip of the last thirty days
 * where each square is a day (green: every task done, light: some done).
 */
export function HomeProgressCard({
  childDetail,
  timeline,
}: {
  childDetail: ChildDetail
  timeline: TimelineResponse | null
}) {
  const t = useTranslations('b2b.pages.childDetail')
  const tp = useTranslations('b2b.pages.childProfile.home')
  const locale = useLocale()
  const days = timeline?.days ?? []
  const byDate = new Map(days.map((d) => [d.date.slice(0, 10), d]))
  const attempted = days.reduce((s, d) => s + d.tasksAttempted, 0)
  const completed = days.reduce((s, d) => s + d.tasksCompleted, 0)
  const rate = attempted > 0 ? Math.round((completed / attempted) * 100) : null
  const short = (d: string) =>
    new Date(`${d.slice(0, 10)}T12:00:00`).toLocaleDateString(locale, {
      day: 'numeric',
      month: 'short',
    })

  const stats: Array<{ label: string; value: string | number }> = [
    { label: t('tasksCompleted'), value: childDetail.completedTasksCount },
    ...(childDetail.speechStepNumber
      ? [{ label: t('roadmapStep'), value: childDetail.speechStepNumber }]
      : []),
    { label: tp('rate'), value: rate === null ? '—' : `${rate}%` },
    {
      label: t('lastActive'),
      value: childDetail.lastActiveDate ? short(childDetail.lastActiveDate) : '—',
    },
  ]

  return (
    <section className="rounded-3xl border border-gray-100 bg-white p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <House className="h-5 w-5 text-teal-600" aria-hidden="true" />
        <h2 className="text-base font-bold text-gray-900">{tp('title')}</h2>
        <span className="text-xs text-gray-400">{tp('hint')}</span>
      </div>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-2xl bg-gray-50 px-4 py-3">
            <dt className="text-xs text-gray-500">{s.label}</dt>
            <dd className="mt-1 text-lg font-bold tabular-nums text-gray-900">{s.value}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-4">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-400">
          {tp('last30')}
        </p>
        <ol className="grid grid-cols-[repeat(15,minmax(0,1fr))] gap-1 sm:grid-cols-[repeat(30,minmax(0,1fr))]">
          {lastDays(30).map((date) => {
            const d = byDate.get(date)
            const summary = d
              ? t('timelineSummary', { completed: d.tasksCompleted, attempted: d.tasksAttempted })
              : tp('noTasks')
            return (
              <li
                key={date}
                title={`${short(date)}: ${summary}`}
                aria-label={`${short(date)}: ${summary}`}
                className={`flex aspect-square items-center justify-center rounded-md ${dayTone(d)}`}
              >
                {d?.feedback ? MOOD[d.feedback.mood] : null}
              </li>
            )
          })}
        </ol>
        <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-emerald-400" aria-hidden="true" />
            {tp('legendAll')}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-teal-200" aria-hidden="true" />
            {tp('legendSome')}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-gray-100" aria-hidden="true" />
            {tp('legendNone')}
          </span>
        </p>
      </div>
    </section>
  )
}
