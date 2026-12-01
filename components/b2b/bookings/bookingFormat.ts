import { CheckCircle2, XCircle, AlertCircle } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import {
  BlockedPeriod,
  BookingStatus,
  IntakeStatus,
  WeekSchedule,
} from '@/components/b2b/bookings/bookingTypes'

// ── Constants ─────────────────────────────────────────────────────────────────

export const DAY_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const

export const STATUS_CONFIG: Record<BookingStatus, { bg: string; text: string; icon: LucideIcon }> =
  {
    pending: { bg: 'bg-amber-100', text: 'text-amber-700', icon: AlertCircle },
    confirmed: {
      bg: 'bg-emerald-100',
      text: 'text-emerald-700',
      icon: CheckCircle2,
    },
    completed: { bg: 'bg-gray-100', text: 'text-gray-600', icon: CheckCircle2 },
    cancelled: { bg: 'bg-rose-100', text: 'text-rose-600', icon: XCircle },
  }

export function formatDate(iso: string, locale: string) {
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(new Date(iso + 'T00:00:00Z'))
}

export function memberDisplayName(name: string, unnamed: string) {
  return name && name.trim() ? name : unnamed
}

export function emptyWeek(): WeekSchedule {
  return Object.fromEntries(
    DAY_KEYS.map((key) => [key, { enabled: false, windows: [{ start: '09:00', end: '18:00' }] }])
  )
}

export const INTAKE_BADGE_CONFIG: Partial<Record<IntakeStatus, { bg: string; text: string }>> = {
  pending: { bg: 'bg-amber-50', text: 'text-amber-700' },
  submitted: { bg: 'bg-indigo-50', text: 'text-indigo-700' },
  reviewed: { bg: 'bg-gray-100', text: 'text-gray-500' },
}

// ── Slot helpers (pure) ───────────────────────────────────────────────────────

export const DOW_MAP = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']

export function dayKeyFromIso(iso: string) {
  return DOW_MAP[new Date(iso + 'T00:00:00Z').getUTCDay()]
}

export function generateDaySlots(
  windows: { start: string; end: string }[],
  slotMin: number,
  breakMin: number
) {
  const result: { start: string; end: string }[] = []
  for (const w of windows) {
    const [wh, wm] = w.start.split(':').map(Number)
    const [eh, em] = w.end.split(':').map(Number)
    let cur = wh * 60 + wm
    const endM = eh * 60 + em
    while (cur + slotMin <= endM) {
      const fmt = (m: number) =>
        `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
      result.push({ start: fmt(cur), end: fmt(cur + slotMin) })
      cur += slotMin + breakMin
    }
  }
  return result
}

export function findBlockForSlot(
  date: string,
  start: string,
  end: string,
  blocks: BlockedPeriod[]
): BlockedPeriod | null {
  return (
    blocks.find((b) => {
      if (date < b.startDate || date > b.endDate) return false
      if (!b.startTime || !b.endTime) return true // full-day block
      return b.startTime <= start && b.endTime >= end
    }) ?? null
  )
}
