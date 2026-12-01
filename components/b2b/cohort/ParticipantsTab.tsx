'use client'

import { useState } from 'react'
import { apiClient } from '@/lib/b2b/api'
import { Loader2, Users } from 'lucide-react'
import { EmptyState, GradientAvatar } from '@/components/ui/soft'
import {
  Cohort,
  CourseDetailT,
  PAYMENT_STYLE,
  Participant,
  PaymentStatus,
} from '@/components/b2b/cohort/cohortModel'

// ─── Participants Tab ─────────────────────────────────────────────────────────

export function ParticipantsTab({
  participants,
  orgId,
  cohortId,
  isAdmin,
  cohort,
  onParticipantsChange,
  t,
}: {
  participants: Participant[]
  orgId: string
  cohortId: string
  isAdmin: boolean
  cohort: Cohort
  onParticipantsChange: (p: Participant[]) => void
  t: CourseDetailT
}) {
  const [saving, setSaving] = useState<string | null>(null)

  const updatePayment = async (p: Participant, status: PaymentStatus) => {
    setSaving(p.id)
    try {
      await apiClient.updateCohortParticipant(orgId, cohortId, p.id, {
        paymentStatus: status,
        amountPaid: status === 'paid' ? p.totalAmount : p.amountPaid,
      })
      onParticipantsChange(
        participants.map((x) =>
          x.id === p.id
            ? {
                ...x,
                paymentStatus: status,
                amountPaid: status === 'paid' ? x.totalAmount : x.amountPaid,
              }
            : x
        )
      )
    } catch {
      alert(t('errors.updatePayment'))
    } finally {
      setSaving(null)
    }
  }

  if (participants.length === 0) {
    return (
      <EmptyState
        icon={Users}
        tone="violet"
        title={t('participants.emptyTitle')}
        hint={t('participants.emptyHint')}
      />
    )
  }

  const active = participants.filter((p) => p.status === 'active')
  const dropped = participants.filter((p) => p.status !== 'active')
  const paidCount = participants.filter((p) => p.paymentStatus === 'paid').length
  const pendingCount = participants.filter((p) => p.paymentStatus === 'pending').length

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <p className="text-sm text-gray-500">
          {t('participants.occupiedSeats', { active: active.length, max: cohort.maxParticipants })}
        </p>
        <div className="flex items-center gap-2 text-xs">
          <span className="bg-emerald-100 text-emerald-700 px-2.5 py-1 rounded-full font-semibold">
            {t('participants.paidCount', { count: paidCount })}
          </span>
          <span className="bg-amber-100 text-amber-700 px-2.5 py-1 rounded-full font-semibold">
            {t('participants.pendingCount', { count: pendingCount })}
          </span>
        </div>
      </div>

      <div className="space-y-2">
        {active.map((p) => {
          const py = PAYMENT_STYLE[p.paymentStatus]
          return (
            <div
              key={p.id}
              className="bg-white border border-gray-100 rounded-2xl shadow-sm p-4 flex items-center gap-3.5"
            >
              <GradientAvatar name={p.childName} initials={p.childName[0]?.toUpperCase() ?? '?'} />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-gray-900 truncate">{p.childName}</p>
                <p className="text-xs text-gray-500 truncate">
                  {p.parentName || t('participants.parentMissing')}
                  {p.parentPhone && ` · ${p.parentPhone}`}
                </p>
              </div>
              {isAdmin ? (
                <div className="flex items-center gap-2 shrink-0">
                  {saving === p.id ? (
                    <Loader2 className="w-4 h-4 animate-spin text-gray-400" />
                  ) : (
                    <select
                      value={p.paymentStatus}
                      onChange={(e) => updatePayment(p, e.target.value as PaymentStatus)}
                      className={`text-xs font-semibold px-3 py-1.5 rounded-full border-0 cursor-pointer ${py.bg}`}
                    >
                      <option value="paid">{t('paymentStatus.paid')}</option>
                      <option value="partial">{t('paymentStatus.partial')}</option>
                      <option value="pending">{t('paymentStatus.pending')}</option>
                    </select>
                  )}
                  {cohort.price > 0 && (
                    <span className="text-sm font-medium text-gray-700 shrink-0">
                      {p.amountPaid.toLocaleString()} / {p.totalAmount.toLocaleString()}{' '}
                      {p.currency}
                    </span>
                  )}
                </div>
              ) : (
                <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${py.bg}`}>
                  {t(py.labelKey)}
                </span>
              )}
            </div>
          )
        })}
      </div>

      {dropped.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2">
            {t('participants.inactiveTitle')}
          </p>
          <div className="space-y-2 opacity-60">
            {dropped.map((p) => (
              <div
                key={p.id}
                className="bg-white border border-gray-100 rounded-2xl p-4 flex items-center gap-3.5"
              >
                <div className="w-9 h-9 rounded-full bg-gray-100 text-gray-400 flex items-center justify-center text-sm font-bold shrink-0">
                  {p.childName[0]?.toUpperCase() ?? '?'}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-600 truncate">{p.childName}</p>
                  <p className="text-xs text-gray-400 truncate">{p.parentName}</p>
                </div>
                <span className="text-xs text-gray-400">
                  {p.status === 'dropped' ? t('participants.dropped') : t('participants.completed')}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
