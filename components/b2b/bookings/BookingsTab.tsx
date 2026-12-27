'use client'

import { useEffect, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { apiClient, type Branch } from '@/lib/b2b/api'
import { Calendar, Clock, Loader2, CalendarDays, Eye, X, GitBranch, Video } from 'lucide-react'
import clsx from 'clsx'
import { EmptyState, SoftPill } from '@/components/ui/soft'
import { buttonClass } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { Booking, BookingStatus, IntakeSubmission } from '@/components/b2b/bookings/bookingTypes'
import { formatDate } from '@/components/b2b/bookings/bookingFormat'
import { IntakeBadge, StatusBadge } from '@/components/b2b/bookings/BookingBadges'

export function ClientBriefModal({
  submission,
  bookingId,
  orgId,
  onClose,
  onReviewed,
}: {
  submission: IntakeSubmission
  bookingId: string
  orgId: string
  onClose: () => void
  onReviewed: () => void
}) {
  const t = useTranslations('b2b.pages.bookings')
  const locale = useLocale()
  const [marking, setMarking] = useState(false)
  const snap = submission.templateSnapshot
  const sections = snap.sections ?? [{ id: '_', title: '', fields: snap.fields }]
  const submittedAt = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(
    new Date(submission.submittedAt)
  )

  const handleMarkReviewed = async () => {
    setMarking(true)
    try {
      await apiClient.markIntakeReviewed(orgId, bookingId)
      onReviewed()
    } finally {
      setMarking(false)
    }
  }

  return (
    <Modal onClose={onClose} size="lg">
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
        <div>
          <h3 className="font-bold text-gray-900">{t('clientBriefTitle')}</h3>
          <p className="text-xs text-gray-400 mt-0.5">{t('submittedAt', { date: submittedAt })}</p>
        </div>
        <button
          onClick={onClose}
          className="p-2 rounded-xl hover:bg-gray-100 text-gray-400 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Content */}
      <div className="overflow-y-auto flex-1 px-6 py-4 space-y-5">
        {sections.map((sec) => (
          <div key={sec.id}>
            {sec.title && (
              <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-3">
                {sec.title}
              </p>
            )}
            <div className="space-y-3">
              {sec.fields.map((field) => {
                const val = submission.answers[field.id]
                const display =
                  val === true
                    ? t('yes')
                    : val === false
                      ? t('no')
                      : (val as string) || t('emptyValue')
                return (
                  <div key={field.id} className="bg-gray-50 rounded-2xl px-4 py-3">
                    <p className="text-xs text-gray-400 mb-1">{field.label}</p>
                    <p className="text-sm font-semibold text-gray-900 whitespace-pre-wrap">
                      {display}
                    </p>
                  </div>
                )
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Footer */}
      <div className="px-6 py-4 border-t border-gray-100 flex gap-3">
        <button onClick={onClose} className={buttonClass('secondary', true)}>
          {t('close')}
        </button>
        <button
          onClick={handleMarkReviewed}
          disabled={marking}
          className="flex-1 min-h-[48px] py-3 rounded-2xl bg-indigo-600 text-white text-sm font-semibold shadow-md shadow-indigo-600/20 hover:bg-indigo-700 disabled:opacity-60 flex items-center justify-center gap-2"
        >
          {marking ? <Loader2 className="w-4 h-4 animate-spin" /> : <Eye className="w-4 h-4" />}
          {t('markReviewed')}
        </button>
      </div>
    </Modal>
  )
}

// What the server writes when a held booking is released for lack of payment.
const PAYMENT_EXPIRED_REASON = 'Payment was not received within 24 hours'

// ── Bookings tab ──────────────────────────────────────────────────────────────

export function BookingsTab({
  orgId,
  specialistId,
  isAdmin,
}: {
  orgId: string
  specialistId?: string
  isAdmin?: boolean
}) {
  const t = useTranslations('b2b.pages.bookings')
  const locale = useLocale()
  const [bookings, setBookings] = useState<Booking[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState('')
  const [branches, setBranches] = useState<Branch[]>([])
  const [branchFilter, setBranchFilter] = useState('')
  const [actionLoading, setActionLoading] = useState<string | null>(null)
  const [briefBookingId, setBriefBookingId] = useState<string | null>(null)
  const [briefSubmission, setBriefSubmission] = useState<IntakeSubmission | null>(null)
  const [briefLoading, setBriefLoading] = useState(false)

  const FILTERS = [
    { value: '', label: t('filterAll') },
    { value: 'pending', label: t('filterPending') },
    { value: 'confirmed', label: t('filterConfirmed') },
    { value: 'completed', label: t('filterCompleted') },
    { value: 'cancelled', label: t('filterCancelled') },
  ]

  useEffect(() => {
    setLoading(true)
    apiClient
      .getOrgBookings(orgId, filter || undefined, specialistId, branchFilter || undefined)
      .then((res) => setBookings(res.bookings as Booking[]))
      .finally(() => setLoading(false))
  }, [orgId, filter, specialistId, branchFilter])

  useEffect(() => {
    if (!isAdmin) return
    apiClient
      .getBranches(orgId)
      .then((res) => setBranches(res.branches ?? []))
      .catch(() => setBranches([]))
  }, [orgId, isAdmin])

  const handleStatus = async (b: Booking, next: BookingStatus) => {
    setActionLoading(b.id)
    try {
      await apiClient.updateBookingStatus(orgId, b.id, next as any)
      setBookings((prev) => prev.map((x) => (x.id === b.id ? { ...x, status: next } : x)))
    } finally {
      setActionLoading(null)
    }
  }

  const openBrief = async (b: Booking) => {
    setBriefBookingId(b.id)
    setBriefSubmission(null)
    setBriefLoading(true)
    try {
      const res = await apiClient.getBookingIntake(orgId, b.id)
      setBriefSubmission((res.intake as IntakeSubmission) ?? null)
    } catch {
      setBriefSubmission(null)
    } finally {
      setBriefLoading(false)
    }
  }

  const handleReviewed = (bookingId: string) => {
    setBookings((prev) =>
      prev.map((x) => (x.id === bookingId ? { ...x, intakeStatus: 'reviewed' } : x))
    )
    setBriefBookingId(null)
    setBriefSubmission(null)
  }

  const transitions: Record<BookingStatus, BookingStatus[]> = {
    pending: ['confirmed', 'cancelled'],
    confirmed: ['completed', 'cancelled'],
    completed: [],
    cancelled: [],
  }

  return (
    <div className="space-y-4">
      {/* Filter pills */}
      <div className="flex gap-2 flex-wrap">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            onClick={() => setFilter(f.value)}
            className={clsx(
              'min-h-[44px] px-5 py-2 rounded-full text-base font-semibold transition-all',
              filter === f.value
                ? 'bg-primary-600 text-white shadow-md shadow-primary-600/20'
                : 'bg-white text-gray-600 border border-gray-200 hover:border-gray-300 hover:bg-gray-50'
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      {isAdmin && branches.length > 1 && (
        <div className="flex items-center gap-2">
          <GitBranch className="w-4 h-4 text-gray-400" />
          <span className="text-sm text-gray-500">Филиал:</span>
          <select
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            className="border border-gray-200 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400"
          >
            <option value="">Все филиалы</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="w-8 h-8 text-primary-500 animate-spin" />
        </div>
      ) : bookings.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          tone="amber"
          title={t('emptyBookingsTitle')}
          hint={t('emptyBookingsDescription')}
        />
      ) : (
        <div className="space-y-3">
          {bookings.map((b) => {
            const next = transitions[b.status]
            const actioning = actionLoading === b.id
            return (
              <div
                key={b.id}
                className="bg-white border border-gray-100 rounded-3xl p-5 shadow-sm hover:shadow-md transition-shadow flex flex-col sm:flex-row sm:items-center gap-4"
              >
                <div className="flex items-center gap-3 sm:w-44 flex-shrink-0">
                  <div className="w-12 h-12 rounded-2xl bg-primary-100 flex items-center justify-center">
                    <Calendar className="w-6 h-6 text-primary-600" />
                  </div>
                  <div>
                    <p className="text-base font-bold text-gray-900">
                      {formatDate(b.date, locale)}
                    </p>
                    <p className="text-sm text-gray-500 flex items-center gap-1 mt-0.5">
                      <Clock className="w-3.5 h-3.5" />
                      {b.startTime}–{b.endTime}
                    </p>
                  </div>
                </div>
                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <StatusBadge status={b.status} label={t(`status.${b.status}`)} />
                    {b.paymentStatus === 'pending' &&
                      (b.status === 'pending' || b.status === 'confirmed') && (
                        <SoftPill tone="amber">
                          {t('paymentPending')}
                          {b.paymentDueAt
                            ? ` · ${new Date(b.paymentDueAt).toLocaleString(locale, {
                                day: 'numeric',
                                month: 'short',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}`
                            : ''}
                        </SoftPill>
                      )}
                    {b.paymentStatus === 'paid' && (
                      <SoftPill tone="emerald">{t('paymentPaid')}</SoftPill>
                    )}
                    {/* a form still "not filled in" on a cancelled or finished visit is only noise */}
                    {b.intakeStatus &&
                      b.intakeStatus !== 'not_required' &&
                      (b.status === 'pending' || b.status === 'confirmed') && (
                        <IntakeBadge
                          status={b.intakeStatus}
                          label={t(`intakeStatus.${b.intakeStatus}`)}
                          onView={
                            b.intakeStatus === 'submitted' || b.intakeStatus === 'reviewed'
                              ? () => openBrief(b)
                              : undefined
                          }
                        />
                      )}
                  </div>
                  {b.meetingUrl && b.status === 'confirmed' && (
                    <a
                      href={b.meetingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary-700 hover:underline"
                    >
                      <Video className="w-4 h-4" />
                      {t('joinMeet')}
                    </a>
                  )}
                  {b.notes && <p className="text-sm text-gray-600 truncate">{b.notes}</p>}
                  {b.cancelReason && (
                    <p className="text-sm text-red-600">
                      {b.cancelReason === PAYMENT_EXPIRED_REASON
                        ? t('reasonPaymentExpired')
                        : b.cancelReason}
                    </p>
                  )}
                </div>
                {next.length > 0 && (
                  <div className="flex gap-2 flex-shrink-0">
                    {actioning ? (
                      <Loader2 className="w-5 h-5 text-primary-500 animate-spin" />
                    ) : (
                      next.map((s) => (
                        <button
                          key={s}
                          onClick={() => handleStatus(b, s)}
                          className={clsx(
                            'min-h-[48px] px-5 py-2 rounded-2xl text-base font-semibold transition-colors',
                            s === 'cancelled'
                              ? 'text-rose-600 bg-rose-50 hover:bg-rose-100'
                              : 'text-white bg-primary-600 hover:bg-primary-700 shadow-sm'
                          )}
                        >
                          {t(`actions.${s}`)}
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {/* Brief loading overlay */}
      {briefLoading && briefBookingId && (
        <Modal>
          <Loader2 className="w-8 h-8 text-indigo-500 animate-spin" />
          <p className="text-sm text-gray-500 font-medium">{t('loadingBrief')}</p>
        </Modal>
      )}

      {/* Client brief modal */}
      {!briefLoading && briefBookingId && briefSubmission && (
        <ClientBriefModal
          submission={briefSubmission}
          bookingId={briefBookingId}
          orgId={orgId}
          onClose={() => {
            setBriefBookingId(null)
            setBriefSubmission(null)
          }}
          onReviewed={() => handleReviewed(briefBookingId)}
        />
      )}
    </div>
  )
}
