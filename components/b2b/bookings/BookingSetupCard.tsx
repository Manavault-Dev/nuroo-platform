'use client'

import { useEffect, useState } from 'react'
import { Link } from '@/i18n/navigation'
import { useTranslations } from 'next-intl'
import { ArrowRight } from 'lucide-react'
import { apiClient } from '@/lib/b2b/api'
import { setupItems, type BookingSetup } from '@/lib/b2b/bookingSetup'

/**
 * Says plainly why parents cannot book here yet and what is still empty in the profile,
 * each with a button to the page that fixes it. Hidden once nothing is left to do, and
 * quietly hidden when the setup cannot be read: it must never get in the way of the page.
 */
export function BookingSetupCard({
  orgId,
  role,
  uid,
  /** on the bookings page the why-it's-off part matters most; on the dashboard it is a nudge */
  variant,
}: {
  orgId: string
  role: 'admin' | 'specialist'
  uid: string | null | undefined
  variant: 'page' | 'dashboard'
}) {
  const [setup, setSetup] = useState<BookingSetup | null>(null)

  useEffect(() => {
    let cancelled = false
    apiClient
      .getBookingSetup(orgId)
      .then((res) => {
        if (!cancelled) setSetup(res)
      })
      .catch(() => {
        if (!cancelled) setSetup(null)
      })
    return () => {
      cancelled = true
    }
  }, [orgId])

  if (!setup) return null
  return <BookingSetupView setup={setup} role={role} orgId={orgId} uid={uid} variant={variant} />
}

/**
 * The card itself, without loading: what is shown once the facts are known.
 *
 * Deliberately one thing at a time: the next step, in plain words, with one big button.
 * Everything after it is a single quiet line, so nobody faces a wall of problems.
 */
export function BookingSetupView({
  setup,
  role,
  orgId,
  uid,
  variant,
}: {
  setup: BookingSetup
  role: 'admin' | 'specialist'
  orgId: string
  uid: string | null | undefined
  variant: 'page' | 'dashboard'
}) {
  const t = useTranslations('b2b.pages.bookingSetup')
  const items = setupItems({ setup, role, orgId, uid })
  if (items.length === 0) return null

  // blockers come first in the list: they are what keeps booking switched off
  const [next, ...later] = items
  const off = items.some((i) => i.kind === 'blocker')
  const fields = next.fields.map((f) => t(`field.${f}`)).join(', ')

  return (
    <section
      aria-labelledby={`booking-setup-${variant}`}
      className={`rounded-3xl border bg-white p-5 shadow-sm sm:p-6 ${
        off ? 'border-amber-200' : 'border-gray-100'
      }`}
    >
      <h2 id={`booking-setup-${variant}`} className="text-lg font-bold text-gray-900">
        {off ? t('offTitle') : t('profileTitle')}
      </h2>
      <p className="mt-1 text-base text-gray-600">{off ? t('offHint') : t('profileHint')}</p>

      <div className="mt-4 flex flex-col gap-4 rounded-2xl bg-gray-50 p-4 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <p className="text-base font-semibold text-gray-900">{t(`item.${next.id}.title`)}</p>
          <p className="mt-1 text-sm text-gray-600">
            {t(`item.${next.id}.detail`, { count: next.count, fields })}
          </p>
        </div>
        <Link
          href={next.href}
          className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-2xl bg-primary-600 px-6 py-3 text-base font-semibold text-white transition-colors hover:bg-primary-700"
        >
          {t(`item.${next.id}.action`)}
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>

      {later.length > 0 && (
        <p className="mt-3 text-sm text-gray-500">
          {t('later', { list: later.map((i) => t(`item.${i.id}.short`)).join(', ') })}
        </p>
      )}
    </section>
  )
}
