import type { VacationReason } from './finance'

export type DiagnosticDomain =
  | 'speech'
  | 'understanding'
  | 'fineMotor'
  | 'grossMotor'
  | 'attention'
  | 'memory'
  | 'social'
  | 'selfCare'

export type JournalType = 'achievement' | 'event'
export type EventKind = 'illness' | 'injury' | 'groupChange' | 'holiday' | 'parentTalk' | 'other'

/** Where a child is: when admitted, which group and teacher, and the classes of their programme. */
export interface ChildPlacement {
  enrolledAt: string | null
  /** the day they joined in the system: a hint for the admission day */
  joinedAt: string | null
  groups: Array<{
    id: string
    name: string
    color: string | null
    ownerId: string
    ownerName: string | null
  }>
  teacher: { id: string; name: string | null } | null
  program: string[]
  /** every class the organization offers */
  catalog: string[]
  vacation: { from: string; to: string | null; reason: VacationReason; note: string | null } | null
}

export type AttendanceStatus = 'present' | 'absent' | 'late'

export interface ChildAttendance {
  days: Array<{ date: string; status: AttendanceStatus }>
  vacation: { from: string; to: string | null; reason: VacationReason; note: string | null } | null
}

export interface DiagnosticInput {
  date: string
  area: string
  scores: Partial<Record<DiagnosticDomain, number>>
  conclusion?: string | null
  recommendations?: string | null
  visibleToParent: boolean
}

export interface Diagnostic extends Required<
  Omit<DiagnosticInput, 'conclusion' | 'recommendations'>
> {
  id: string
  conclusion: string | null
  recommendations: string | null
  authorId: string
  authorName: string
  createdAt: string | null
}

export interface JournalInput {
  type: JournalType
  date: string
  title: string
  text?: string | null
  kind?: EventKind | null
  visibleToParent: boolean
}

export interface JournalEntry {
  id: string
  type: JournalType
  date: string
  title: string
  text: string | null
  kind: EventKind | null
  visibleToParent: boolean
  authorId: string
  authorName: string
  createdAt: string | null
}
