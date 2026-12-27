export type BookingStatus = 'pending' | 'confirmed' | 'completed' | 'cancelled'

export type IntakeStatus = 'not_required' | 'pending' | 'submitted' | 'reviewed'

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

export interface IntakeSubmission {
  answers: Record<string, string | boolean>
  submittedAt: string
  templateSnapshot: {
    name: string
    fields: IntakeField[]
    sections?: IntakeSection[]
  }
}

export interface Booking {
  id: string
  orgId: string
  specialistId: string
  date: string
  startTime: string
  endTime: string
  status: BookingStatus
  intakeStatus: IntakeStatus
  intakeFormId: string | null
  notes: string | null
  cancelReason: string | null
  /** Google Meet link of a confirmed online visit */
  meetingUrl?: string | null
  /** payment through Finik: absent when nothing is charged */
  paymentStatus?: 'pending' | 'paid' | 'released' | null
  paymentDueAt?: string | null
}

export interface TeamMember {
  uid: string
  name: string
  role: 'admin' | 'specialist'
}

export interface Service {
  id: string
  name: string
  description: string | null
  durationMinutes: number
  price: number
  currency: string
  specialistId: string
  intakeFormId: string | null
  isOnline?: boolean
}

export interface DaySchedule {
  enabled: boolean
  windows: { start: string; end: string }[]
}

export type WeekSchedule = Record<string, DaySchedule>

// ── Types for blocking ────────────────────────────────────────────────────────

export interface BlockedPeriod {
  id: string
  startDate: string
  endDate: string
  startTime: string | null
  endTime: string | null
  reason: string | null
}
