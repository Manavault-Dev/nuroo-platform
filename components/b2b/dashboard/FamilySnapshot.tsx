'use client'

import { Link } from '@/i18n/navigation'
import { useTranslations } from 'next-intl'
import { ChevronRight, HeartHandshake } from 'lucide-react'
import type { ChildSummary } from '@/lib/b2b/api'
import { daysSince, initialsOf } from '@/lib/b2b/dashboardRules'

function Row({
  child,
  orgId,
  detail,
  trailing,
}: {
  child: ChildSummary
  orgId: string
  detail: string
  trailing?: React.ReactNode
}) {
  return (
    <Link
      href={`/b2b/children/${child.id}?orgId=${orgId}`}
      className="group flex items-center gap-3 px-5 py-3 transition-colors hover:bg-gray-50 sm:px-6"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-primary-100 to-sky-100 text-xs font-bold text-primary-700">
        {initialsOf(child.name)}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-gray-900">{child.name}</span>
        <span className="block truncate text-xs text-gray-500">{detail}</span>
      </span>
      {trailing}
      <ChevronRight className="h-4 w-4 shrink-0 text-gray-300 group-hover:text-gray-500" />
    </Link>
  )
}

/** Families that connected but have not started, and who was active last. */
export function FamilySnapshot({ childList, orgId }: { childList: ChildSummary[]; orgId: string }) {
  const t = useTranslations('b2b.pages.dashboard')

  const waiting = childList.filter((c) => c.parentId && !c.lastActiveDate).slice(0, 4)
  const recent = [...childList]
    .filter((c) => c.lastActiveDate)
    .sort(
      (a, b) =>
        new Date(b.lastActiveDate as string).getTime() -
        new Date(a.lastActiveDate as string).getTime()
    )
    .slice(0, 4)
  if (waiting.length === 0 && recent.length === 0) return null

  const lastSeen = (date: string | undefined) => {
    const days = daysSince(date)
    if (days === null) return t('lastSeenNever')
    return days === 0 ? t('lastSeenToday') : t('lastSeenDaysAgo', { days })
  }

  return (
    <section
      aria-labelledby="families-title"
      className="rounded-3xl border border-gray-100 bg-white shadow-sm"
    >
      <div className="flex items-center justify-between gap-3 px-5 pt-5 sm:px-6">
        <h2
          id="families-title"
          className="flex items-center gap-2.5 text-base font-bold text-gray-900"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-100">
            <HeartHandshake className="h-5 w-5 text-rose-500" aria-hidden="true" />
          </span>
          {t('familySnapshot')}
        </h2>
        <Link
          href={`/b2b/children?orgId=${orgId}`}
          className="text-xs font-semibold text-primary-600 hover:text-primary-700"
        >
          {t('viewAll')}
        </Link>
      </div>

      {waiting.length > 0 && (
        <div className="mt-3">
          <h3 className="px-5 text-xs font-semibold uppercase tracking-wider text-gray-400 sm:px-6">
            {t('awaitingActivation')}
          </h3>
          <div className="mt-1 divide-y divide-gray-100">
            {waiting.map((child) => (
              <Row
                key={child.id}
                child={child}
                orgId={orgId}
                detail={t('notActiveYet')}
                trailing={
                  <span className="shrink-0 text-xs font-medium text-amber-600">
                    {t('welcome')}
                  </span>
                }
              />
            ))}
          </div>
        </div>
      )}

      {recent.length > 0 && (
        <div className="mt-3 pb-1">
          <h3 className="px-5 text-xs font-semibold uppercase tracking-wider text-gray-400 sm:px-6">
            {t('recentActivity')}
          </h3>
          <div className="mt-1 divide-y divide-gray-100">
            {recent.map((child) => (
              <Row
                key={child.id}
                child={child}
                orgId={orgId}
                detail={t('lastSeenWithValue', { value: lastSeen(child.lastActiveDate) })}
                trailing={
                  <span className="shrink-0 text-right">
                    <span className="block text-sm font-semibold text-gray-900 tabular-nums">
                      {child.completedTasksCount}
                    </span>
                    <span className="block text-[10px] uppercase tracking-wider text-gray-400">
                      {t('tasksMetric')}
                    </span>
                  </span>
                }
              />
            ))}
          </div>
        </div>
      )}
    </section>
  )
}
