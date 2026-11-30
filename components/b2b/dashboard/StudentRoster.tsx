'use client'

import { Link } from '@/i18n/navigation'
import { useTranslations } from 'next-intl'
import { CheckCircle2, ChevronRight } from 'lucide-react'
import type { ChildSummary } from '@/lib/b2b/api'
import { daysSince, initialsOf } from '@/lib/b2b/dashboardRules'

function Row({ child, orgId }: { child: ChildSummary; orgId: string }) {
  const t = useTranslations('b2b.pages.dashboard')
  const days = daysSince(child.lastActiveDate)
  const status =
    days === null
      ? { label: t('statusNew'), cls: 'bg-sky-50 text-sky-700' }
      : days <= 7
        ? { label: t('statusActive'), cls: 'bg-emerald-50 text-emerald-700' }
        : { label: t('statusInactive'), cls: 'bg-amber-50 text-amber-700' }

  return (
    <Link
      href={`/b2b/children/${child.id}?orgId=${orgId}`}
      className="group flex items-center gap-4 border-b border-gray-50 px-5 py-3 transition-colors last:border-0 hover:bg-gray-50"
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-50 text-sm font-semibold text-primary-700">
        {initialsOf(child.name)}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate text-sm font-semibold text-gray-900">{child.name}</span>
          {child.age !== undefined && (
            <span className="shrink-0 text-xs text-gray-400">
              {t('ageYearsShort', { age: child.age })}
            </span>
          )}
        </span>
      </span>
      <span className="hidden shrink-0 items-center gap-4 sm:flex">
        <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${status.cls}`}>
          {status.label}
        </span>
        <span className="w-20 text-right text-xs tabular-nums text-gray-400">
          {days === null
            ? t('lastSeenNever')
            : days === 0
              ? t('lastSeenToday')
              : t('lastSeenDaysAgo', { days })}
        </span>
        <span className="flex w-12 items-center justify-end gap-1 text-xs text-gray-500">
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
          <span className="font-medium tabular-nums">{child.completedTasksCount}</span>
        </span>
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-gray-300 group-hover:text-gray-500" />
    </Link>
  )
}

/** A specialist's own children, newest activity at the top of the list they know. */
export function StudentRoster({ childList, orgId }: { childList: ChildSummary[]; orgId: string }) {
  const t = useTranslations('b2b.pages.dashboard')
  return (
    <section
      aria-labelledby="roster-title"
      className="overflow-hidden rounded-3xl border border-gray-100 bg-white shadow-sm"
    >
      <div className="flex items-center justify-between gap-3 px-5 py-4">
        <div>
          <h2 id="roster-title" className="text-base font-bold text-gray-900">
            {t('assignedStudents')}
          </h2>
          <p className="mt-0.5 text-xs text-gray-400">
            {t('therapyCaseload', { count: childList.length })}
          </p>
        </div>
        <Link
          href={`/b2b/children?orgId=${orgId}`}
          className="text-xs font-semibold text-primary-600 hover:text-primary-700"
        >
          {t('allStudents')}
        </Link>
      </div>
      {childList.length === 0 ? (
        <p className="border-t border-gray-100 px-5 py-8 text-center text-sm text-gray-500">
          {t('yourCaseloadIsEmpty')}
        </p>
      ) : (
        <div className="border-t border-gray-100">
          {childList.map((child) => (
            <Row key={child.id} child={child} orgId={orgId} />
          ))}
        </div>
      )}
    </section>
  )
}
