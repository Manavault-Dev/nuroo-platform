'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { usePageAuth } from '@/lib/b2b/usePageAuth'
import clsx from 'clsx'
import { BookingsTab } from '@/components/b2b/bookings/BookingsTab'
import { ServicesTab } from '@/components/b2b/bookings/ServicesTab'
import { ScheduleTab } from '@/components/b2b/bookings/ScheduleTab'

type Tab = 'bookings' | 'services' | 'schedule'

// ── Page ──────────────────────────────────────────────────────────────────────

export default function BookingsPage() {
  const t = useTranslations('b2b.pages.bookings')
  const { orgId, isLoading, isAdmin, profile } = usePageAuth()
  const [tab, setTab] = useState<Tab>('bookings')

  const specialistId = isAdmin ? undefined : (profile?.uid ?? undefined)

  const TABS: { id: Tab; label: string }[] = [
    { id: 'bookings', label: t('tabBookings') },
    { id: 'services', label: t('tabServices') },
    { id: 'schedule', label: t('tabSchedule') },
  ]

  if (isLoading || !orgId) return null

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 space-y-6">
      {/* Header */}
      <div>
        <p className="text-sm text-gray-500">
          {t('subtitlePrefix')}{' '}
          <button
            onClick={() => setTab('services')}
            className="text-primary-600 hover:underline font-medium"
          >
            {t('subtitleServices')}
          </button>
          {t('subtitleMiddle')}{' '}
          <button
            onClick={() => setTab('schedule')}
            className="text-primary-600 hover:underline font-medium"
          >
            {t('subtitleSchedule')}
          </button>{' '}
          {t('subtitleSuffix')}
        </p>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-gray-100 rounded-2xl p-1.5 w-fit max-w-full overflow-x-auto">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={clsx(
              'min-h-[40px] px-5 py-2 rounded-xl text-sm font-semibold transition-all whitespace-nowrap',
              tab === t.id
                ? 'bg-white text-primary-700 shadow-sm'
                : 'text-gray-500 hover:text-gray-700'
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'bookings' && (
        <BookingsTab orgId={orgId} specialistId={specialistId} isAdmin={isAdmin} />
      )}
      {tab === 'services' && (
        <ServicesTab orgId={orgId} isAdmin={isAdmin} specialistId={specialistId} />
      )}
      {tab === 'schedule' && (
        <ScheduleTab orgId={orgId} isAdmin={isAdmin} specialistId={specialistId} />
      )}
    </div>
  )
}
