'use client'

import { useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { usePageAuth } from '@/lib/b2b/usePageAuth'
import clsx from 'clsx'
import { BookingsTab } from '@/components/b2b/bookings/BookingsTab'
import { ServicesTab } from '@/components/b2b/bookings/ServicesTab'
import { ScheduleTab } from '@/components/b2b/bookings/ScheduleTab'
import { BookingSetupCard } from '@/components/b2b/bookings/BookingSetupCard'
import { LeadsBoard } from '@/components/b2b/leads/LeadsBoard'
import { PlanGate } from '@/components/b2b/PlanGate'

type Tab = 'bookings' | 'leads' | 'services' | 'schedule'

// ── Page ──────────────────────────────────────────────────────────────────────

export default function BookingsPage() {
  const t = useTranslations('b2b.pages.bookings')
  const { orgId, isLoading, isAdmin, profile } = usePageAuth()
  const searchParams = useSearchParams()
  const fromLink = searchParams.get('tab')
  const [tab, setTab] = useState<Tab>(
    fromLink === 'services' || fromLink === 'schedule' || fromLink === 'leads'
      ? fromLink
      : 'bookings'
  )

  const specialistId = isAdmin ? undefined : (profile?.uid ?? undefined)

  const TABS: { id: Tab; label: string }[] = [
    { id: 'bookings', label: t('tabBookings') },
    // inquiries are future clients' names and phones: administrators only (the server refuses others too)
    ...(isAdmin ? [{ id: 'leads' as const, label: t('tabLeads') }] : []),
    { id: 'services', label: t('tabServices') },
    { id: 'schedule', label: t('tabSchedule') },
  ]

  if (isLoading || !orgId) return null

  // a link to the inquiries board from someone who may not see it lands on the bookings
  const active: Tab = tab === 'leads' && !isAdmin ? 'bookings' : tab

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 px-4 py-8">
      {active !== 'leads' && (
        <div className="max-w-4xl">
          <BookingSetupCard
            orgId={orgId}
            role={isAdmin ? 'admin' : 'specialist'}
            uid={profile?.uid}
            variant="page"
          />
        </div>
      )}

      {/* Tabs */}
      <div className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-2xl bg-gray-100 p-1.5">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={clsx(
              'min-h-[48px] px-5 py-2 rounded-xl text-base font-semibold transition-all whitespace-nowrap sm:px-6',
              active === t.id
                ? 'bg-white text-primary-700 shadow-sm'
                : 'text-gray-500 hover:text-gray-700'
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {active === 'leads' ? (
        // the board is wide (a column per stage) and has its own plan gate
        <PlanGate feature="advanced_crm" inline>
          <LeadsBoard embedded />
        </PlanGate>
      ) : (
        <div className="max-w-4xl">
          {active === 'bookings' && (
            <BookingsTab orgId={orgId} specialistId={specialistId} isAdmin={isAdmin} />
          )}
          {active === 'services' && (
            <ServicesTab orgId={orgId} isAdmin={isAdmin} specialistId={specialistId} />
          )}
          {active === 'schedule' && (
            <ScheduleTab orgId={orgId} isAdmin={isAdmin} specialistId={specialistId} />
          )}
        </div>
      )}
    </div>
  )
}
