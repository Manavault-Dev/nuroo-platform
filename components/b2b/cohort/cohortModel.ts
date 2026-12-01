import { useTranslations } from 'next-intl'

export type CohortStatus = 'draft' | 'open' | 'full' | 'in_progress' | 'completed' | 'cancelled'

export type SessionStatus = 'scheduled' | 'completed' | 'cancelled' | 'postponed'

export type PaymentStatus = 'paid' | 'partial' | 'pending'

export type CourseDetailT = ReturnType<typeof useTranslations<'b2b.pages.courses.detail'>>

export interface Cohort {
  id: string
  title: string
  description: string
  format: 'online' | 'offline'
  status: CohortStatus
  startDate: string
  endDate: string
  price: number
  currency: string
  maxParticipants: number
  enrolledCount: number
  instructorId: string | null
  instructorName: string | null
  category: string | null
  ageMin: number | null
  ageMax: number | null
  scheduleType: 'manual' | 'recurring'
  meetingUrl: string | null
}

export interface Session {
  id: string
  date: string
  startTime: string
  endTime: string
  format: 'online' | 'offline'
  status: SessionStatus
  topic: string | null
  meetingUrl: string | null
  notes: string | null
}

export interface Participant {
  id: string
  childId: string
  childName: string
  parentName: string
  parentPhone: string | null
  status: 'active' | 'dropped' | 'completed'
  paymentStatus: PaymentStatus
  amountPaid: number
  totalAmount: number
  currency: string
  enrolledAt: string
}

export type AttendanceRecord = Record<string, 'present' | 'absent' | 'late'>

// ─── Status configs ───────────────────────────────────────────────────────────

export const SESSION_STATUS: Record<
  SessionStatus,
  { dot: string; badge: string; labelKey: string }
> = {
  scheduled: {
    dot: 'bg-blue-400',
    badge: 'bg-blue-100 text-blue-700',
    labelKey: 'sessionStatus.scheduled',
  },
  completed: {
    dot: 'bg-emerald-400',
    badge: 'bg-emerald-100 text-emerald-700',
    labelKey: 'sessionStatus.completed',
  },
  cancelled: {
    dot: 'bg-gray-300',
    badge: 'bg-gray-100 text-gray-500',
    labelKey: 'sessionStatus.cancelled',
  },
  postponed: {
    dot: 'bg-amber-400',
    badge: 'bg-amber-100 text-amber-700',
    labelKey: 'sessionStatus.postponed',
  },
}

export const PAYMENT_STYLE: Record<PaymentStatus, { bg: string; labelKey: string }> = {
  paid: { bg: 'bg-emerald-100 text-emerald-700', labelKey: 'paymentStatus.paid' },
  partial: { bg: 'bg-amber-100 text-amber-700', labelKey: 'paymentStatus.partial' },
  pending: { bg: 'bg-gray-100 text-gray-600', labelKey: 'paymentStatus.pending' },
}

export const COHORT_STATUS: Record<CohortStatus, { bg: string; labelKey: string }> = {
  draft: { bg: 'bg-gray-100 text-gray-500', labelKey: 'cohortStatus.draft' },
  open: { bg: 'bg-emerald-100 text-emerald-700', labelKey: 'cohortStatus.open' },
  full: { bg: 'bg-amber-100 text-amber-700', labelKey: 'cohortStatus.full' },
  in_progress: { bg: 'bg-blue-100 text-blue-700', labelKey: 'cohortStatus.inProgress' },
  completed: { bg: 'bg-gray-100 text-gray-600', labelKey: 'cohortStatus.completed' },
  cancelled: { bg: 'bg-red-100 text-red-600', labelKey: 'cohortStatus.cancelled' },
}
