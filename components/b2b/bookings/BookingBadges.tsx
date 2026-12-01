'use client'

import { FileText } from 'lucide-react'
import clsx from 'clsx'
import { BookingStatus, IntakeStatus } from '@/components/b2b/bookings/bookingTypes'
import { INTAKE_BADGE_CONFIG, STATUS_CONFIG } from '@/components/b2b/bookings/bookingFormat'

// ── Sub-components ────────────────────────────────────────────────────────────

export function StatusBadge({ status, label }: { status: BookingStatus; label: string }) {
  const cfg = STATUS_CONFIG[status]
  const Icon = cfg.icon
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold',
        cfg.bg,
        cfg.text
      )}
    >
      <Icon className="w-3.5 h-3.5" />
      {label}
    </span>
  )
}

export function IntakeBadge({
  status,
  label,
  onView,
}: {
  status: IntakeStatus
  label: string
  onView?: () => void
}) {
  const cfg = INTAKE_BADGE_CONFIG[status]
  if (!cfg) return null
  return (
    <button
      onClick={onView}
      disabled={status === 'pending' || !onView}
      className={clsx(
        'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold transition-opacity',
        cfg.bg,
        cfg.text,
        onView && status !== 'pending' ? 'hover:opacity-80 cursor-pointer' : 'cursor-default'
      )}
    >
      <FileText className="w-3.5 h-3.5" />
      {label}
    </button>
  )
}
