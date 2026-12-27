export type BookingStatus = 'pending' | 'confirmed' | 'completed' | 'cancelled' | 'no_show'
export type AttendanceStatus = 'present' | 'no_show' | 'cancelled_late'
export type IntakeStatus = 'not_required' | 'pending' | 'submitted' | 'reviewed'

export type DayOfWeek = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun'

export interface TimeRange {
  start: string // 'HH:MM'
  end: string // 'HH:MM'
}

export interface SpecialistService {
  id: string
  orgId: string
  specialistId: string
  name: string
  description: string | null
  durationMinutes: number
  price: number
  currency: string
  isActive: boolean
  intakeFormId: string | null
  /** held online: a confirmed booking gets a Google Meet link */
  isOnline?: boolean
  createdAt: string
  updatedAt: string
}

/** Weekly availability template stored per specialist */
export interface AvailabilityTemplate {
  specialistId: string
  orgId: string
  /** map of day → list of time windows */
  schedule: Partial<Record<DayOfWeek, TimeRange[]>>
  slotDurationMinutes: number
  breakBetweenSlotsMinutes: number
  updatedAt: string
}

/** A generated bookable time slot */
export interface Slot {
  id: string
  orgId: string
  specialistId: string
  serviceId: string | null
  date: string // 'YYYY-MM-DD'
  startTime: string // 'HH:MM'
  endTime: string // 'HH:MM'
  status: 'available' | 'booked'
  bookingId: string | null
  createdAt: string
}

export interface BookingDoc {
  orgId: string
  specialistId: string
  /** Denormalized from the specialist's member.branchId at creation time (enterprise scoping). */
  branchId: string | null
  parentId: string
  childId: string | null
  serviceId: string | null
  slotId: string
  date: string
  startTime: string
  endTime: string
  status: BookingStatus
  intakeStatus: IntakeStatus
  intakeFormId: string | null
  notes: string | null
  cancelReason: string | null
  attendanceStatus: AttendanceStatus | null
  // Reschedule tracking
  rescheduledAt: string | null
  rescheduledFrom: string | null // previous slotId
  rescheduledFromDate: string | null
  rescheduledFromTime: string | null
  rescheduledBy: string | null // uid who rescheduled
  createdAt: string
  updatedAt: string
  confirmedAt: string | null
  completedAt: string | null
  cancelledAt: string | null
  noShowAt: string | null
  /** Google Calendar event id on the parent's calendar, if they've connected it. */
  googleCalendarEventId?: string | null
  /** The visit on the specialist's calendar, and its Google Meet link if the service is online. */
  specialistEventId?: string | null
  meetingUrl?: string | null
  /** Payment through Finik (see bookingPayment.ts); all absent when nothing is charged. */
  invoiceId?: string | null
  paymentStatus?: 'pending' | 'paid' | 'released' | null
  paymentDueAt?: string | null
  price?: number | null
  paidAt?: string | null
  /** The visit time (date + start) each reminder was sent for (see bookingReminders.service). */
  reminder24hFor?: string | null
  reminder1hFor?: string | null
}

/** A specialist saved to a parent's favorites list */
export interface FavoriteDoc {
  parentId: string
  orgId: string
  specialistId: string
  specialistName: string
  specialistAvatar: string | null
  orgName: string
  savedAt: string
}

/** Waitlist entry for a full cohort */
export interface WaitlistDoc {
  cohortId: string
  orgId: string
  parentId: string
  parentName: string
  childName: string
  phone: string | null
  addedAt: string
  notifiedAt: string | null
  status: 'waiting' | 'notified' | 'enrolled' | 'expired'
}

/** Audit log entry — immutable record of who changed what */
export interface AuditEntry {
  entityType:
    | 'booking'
    | 'cohort'
    | 'participant'
    | 'recommendation'
    | 'organization'
    | 'post'
    | 'expense'
    | 'expenseCategory'
    | 'invoice'
    | 'child'
    | 'group'
  entityId: string
  orgId: string
  action: string // e.g. 'reschedule', 'cancel', 'status_change', 'payment_update'
  actorId: string
  actorRole: 'parent' | 'specialist' | 'org_admin' | 'system' | 'platform_admin'
  before: Record<string, unknown>
  after: Record<string, unknown>
  reason: string | null
  ts: string
}

export interface IntakeField {
  id: string
  label: string
  type: 'text' | 'textarea' | 'select' | 'checkbox'
  options?: string[]
  required: boolean
}

export interface IntakeSection {
  id: string
  title: string
  fields: IntakeField[]
}

export interface IntakeFormDoc {
  orgId: string
  name: string
  fields: IntakeField[]
  sections?: IntakeSection[]
  isActive: boolean
  isDefault?: boolean
  createdAt: string
  updatedAt: string
}

export interface IntakeDraftDoc {
  bookingId: string
  parentId: string
  formId: string
  answers: Record<string, string | boolean>
  updatedAt: string
}

export interface IntakeSubmissionDoc {
  bookingId: string
  parentId: string
  formId: string
  templateSnapshot: {
    name: string
    fields: IntakeField[]
    sections?: IntakeSection[]
  }
  answers: Record<string, string | boolean>
  consentGiven: boolean
  submittedAt: string
}

export interface IntakeReviewDoc {
  reviewedAt: string
  reviewedBy: string
}

/** A manually blocked period in a specialist's schedule */
export interface BlockedPeriod {
  id: string
  specialistId: string
  orgId: string
  startDate: string // 'YYYY-MM-DD'
  endDate: string // 'YYYY-MM-DD' inclusive
  startTime: string | null // 'HH:MM' — null means full-day block
  endTime: string | null // 'HH:MM' — null means full-day block
  reason: string | null
  createdAt: string
}
