export type VacationReason = 'vacation' | 'sick' | 'freeze'
export type DayStatus = 'present' | 'absent' | 'late'
/** what the attendance board shows: a saved status, "vacation" for a child away, or nothing yet */
export type ShownDayStatus = DayStatus | 'vacation' | null

export interface AttendanceChild {
  childId: string
  name: string
  status: ShownDayStatus
  /** the vacation that makes the child away on this day */
  vacation: { from: string; to: string | null; reason: VacationReason } | null
}

export interface AttendanceGroup {
  /** `none` for the children who are in no group */
  key: string
  name: string
  color: string | null
  ownerName: string | null
  children: AttendanceChild[]
  /** when the group's day was last saved */
  markedAt: string | null
}

export interface AttendanceBoard {
  date: string
  today: string
  groups: AttendanceGroup[]
}

export interface VacationInput {
  from: string
  /** null: no end yet (a frozen subscription) */
  to: string | null
  reason: VacationReason
  note?: string | null
}

export interface VacationResult {
  /** months not charged any more, and months left alone because money was already paid */
  zeroed: number
  kept: number
}

export interface FeeRecord {
  childId: string
  childName: string
  amount: number
  currency: string
  status: 'paid' | 'pending' | 'overdue'
  paidAt?: string | null
  note?: string | null
  billingDay?: number
  dueDate?: string
  daysUntilDue?: number
  billingStatus?: 'paid' | 'overdue' | 'due_soon' | 'upcoming'
}

export type BillingMode = 'manual' | 'stripe_test' | 'stripe_live'

export interface BillingStatusResponse {
  ok: boolean
  active: boolean
  planId: string | null
  source: 'subscription' | 'free_trial' | 'early_access' | null
  billingStatus:
    | 'trialing'
    | 'early_access'
    | 'active'
    | 'manual_active'
    | 'past_due'
    | 'expired'
    | 'cancelled'
    | 'canceled'
    | null
  badge: string | null
  error: string | null
  expiresAt: string | null
  limits: { children: number; specialists: number | null } | null
  usage: {
    children: number
    specialists: number
    childrenLimit: number | null
    specialistsLimit: number | null
  } | null
  features: Record<string, boolean> | null
  trial: {
    active: boolean
    planId: string | null
    startedAt: string | null
    expiresAt: string | null
  } | null
  // Stripe-specific fields
  provider?: 'stripe' | 'manual' | 'nuroo' | null
  stripeStatus?: 'trialing' | 'active' | 'past_due' | 'canceled' | null
  plan?: string | null
  trialEndsAt?: string | null
  currentPeriodEnd?: string | null
  stripeCustomerId?: string
  /** Billing mode returned by backend — drives UI branching */
  billingMode?: BillingMode
  /** Product tier chosen at onboarding: 'nuroo' ($15) | 'nuroo_business' ($50) */
  nurooPlan?: 'nuroo' | 'nuroo_business' | null
  billing?: {
    status?: string | null
    plan?: string | null
    provider?: string | null
    trialEndsAt?: string | null
    currentPeriodEnd?: string | null
    cancelAtPeriodEnd?: boolean
    /** Free pilot access (Early Access Mode); null when not on it. */
    earlyAccess?: { scope: 'org' | 'platform'; endsAt: string | null } | null
  }
}

export interface Invoice {
  id: string
  parentId: string
  childId: string
  childName?: string
  amount: number
  currency: 'KGS'
  status: 'upcoming' | 'pending' | 'paid' | 'overdue' | 'failed' | 'expired' | 'canceled'
  paymentUrl?: string
  dueDate: string
  createdAt: string
  paidAt?: string
  description: string
  billingProfileId?: string
  periodStart?: string
  periodEnd?: string
  branchId?: string | null
  /** what the invoice is for */
  sourceType?: InvoiceSourceType
  sourceId?: string
  /** set on a one-time charge that is an entry fee */
  chargeKind?: 'entry_fee'
  /** money given back; the invoice itself stays paid */
  refunds?: InvoiceRefund[]
  /** what has been paid on it so far (a part, or all) */
  paidAmount?: number
}

export type RefundMethod = 'provider_cabinet' | 'cash' | 'bank_transfer' | 'other'

export interface InvoiceRefund {
  id: string
  amount: number
  method: RefundMethod
  /** the organization's reason; a parent does not see it */
  reason?: string
  at: string
}

/** A confirmation of payment (not a fiscal receipt). */
export interface InvoiceReceipt {
  number: string
  invoiceId: string
  orgName: string
  parentName: string
  childName: string
  description: string
  amount: number
  currency: string
  paidAt: string | null
  providerPaymentId: string | null
  fiscal: false
  refunds: Array<{ id: string; amount: number; method: RefundMethod; at: string }>
  refundedTotal: number
  netAmount: number
}

export type InvoiceSourceType = 'monthly_tuition' | 'booking' | 'course' | 'event_ticket' | 'manual'

/** One entry in the history of an invoice. */
export interface InvoiceEvent {
  id: string
  type:
    | 'created'
    | 'status_changed'
    | 'ignored'
    | 'reminder_sent'
    | 'refunded'
    | 'payment_recorded'
    | 'payment_voided'
  cause:
    | 'manual'
    | 'monthly_generation'
    | 'provider_webhook'
    | 'reconciliation'
    | 'staff_refund'
    | 'booking_checkout'
    | 'staff_cancel'
    | 'overdue_check'
    | 'reminder_schedule'
    | 'staff_payment'
  actorRole: 'staff' | 'system' | 'provider'
  actorId: string | null
  from: string | null
  to: string | null
  transactionId: string | null
  amount: number | null
  sourceType: string | null
  note: string | null
  at: string
}

export interface MoneyBucket {
  count: number
  amount: number
}

/** Received, expected and overdue money for a period. */
export interface InvoiceSummary {
  from: string
  to: string
  received: MoneyBucket
  expected: MoneyBucket
  overdue: MoneyBucket
  refunded: MoneyBucket
  bySource: Partial<
    Record<
      InvoiceSourceType,
      { received: MoneyBucket; expected: MoneyBucket; overdue: MoneyBucket; refunded: MoneyBucket }
    >
  >
}

export interface InvoiceExportParams {
  from: string
  to: string
  /** list by the due date (default) or by the day the money arrived */
  basis?: 'due' | 'paid'
  branchId?: string
  lang?: 'ru' | 'en'
}

export type PaymentIncidentKind =
  | 'invoice_not_found'
  | 'unmatched_payment'
  | 'paid_not_confirmed'
  | 'payment_link_dead'
  | 'unknown_at_provider'
  | 'booking_invoice_failed'
  | 'booking_paid_after_release'

/** A payment problem that needs a person. */
export interface PaymentIncident {
  id: string
  kind: PaymentIncidentKind
  invoiceId: string
  transactionId: string
  status: string
  createdAt: string
}

export interface ReconciliationRun {
  checked: number
  matched: number
  healed: number
  newIncidents: number
  resolvedIncidents: number
  errors: number
  partial: boolean
  providerConfigured?: boolean
}

export interface ReconciliationOverview {
  lastRun: (ReconciliationRun & { at: string | null }) | null
  incidents: PaymentIncident[]
}

export interface CreateInvoiceInput {
  parentId: string
  childId: string
  amount: number
  currency: 'KGS'
  description: string
  dueDate: string
}

export interface ChildBillingProfile {
  id: string
  childId: string
  childName?: string
  parentId: string
  amount: number
  currency: 'KGS'
  billingCycle: 'monthly'
  dueDayOfMonth: number
  status: 'active' | 'paused' | 'canceled'
  provider: 'finik'
  nextInvoiceDate: string
  note?: string
  createdAt: string
  updatedAt: string
}

export interface CreateBillingProfileInput {
  childId: string
  parentId: string
  amount: number
  currency: 'KGS'
  billingCycle: 'monthly'
  dueDayOfMonth: number
  note?: string
}

// ── The month board: who owes what ─────────────────────────────────────────

export type BoardState = 'paid' | 'partial' | 'overdue' | 'pending' | 'none'

/** How a family can pay by hand. Finik is recorded by the system. */
export const MANUAL_PAYMENT_METHODS = ['cash', 'bank_transfer', 'card', 'other'] as const
export type ManualPaymentMethod = (typeof MANUAL_PAYMENT_METHODS)[number]

export interface BoardInvoice {
  id: string
  /** YYYY-MM */
  month: string
  amount: number
  paid: number
  remaining: number
  dueDate: string
  /** made by the child's plan: it cannot be deleted, set the month to 0 instead */
  fromPlan: boolean
}

export interface BoardRow {
  childId: string
  name: string
  parentId: string | null
  branchId: string | null
  /** what the child pays each month, the day it is due and the first month charged; null when not set */
  plan: { amount: number; dueDay: number; from?: string } | null
  /** this month: what is asked, what is paid of it, what is left of it */
  month: { charged: number; paid: number; remaining: number; invoiceId: string | null }
  /** everything still owed up to this month, and how much of it is late */
  debt: { total: number; overdue: number }
  state: BoardState
  /** what is owed, oldest first: where the next payment goes */
  owing: BoardInvoice[]
  /** time away that touches this month */
  vacation: { from: string; to: string | null; reason: VacationReason; note: string | null } | null
  /** the child is in the archive: the row is here for what it still owes */
  archived?: { leftOn: string | null } | null
}

export interface BoardTotals {
  expected: number
  received: number
  debt: number
  overdue: number
  counts: Record<BoardState, number>
}

export interface PaymentBoard {
  month: string
  today: string
  rows: BoardRow[]
  totals: BoardTotals
}

export interface AcceptPaymentInput {
  /** the month on screen: the money pays off what was owed up to it */
  month: string
  amount: number
  method: ManualPaymentMethod
  date?: string
  note?: string | null
}

export interface FeePlanInput {
  amount: number
  dueDay: number
  /** the first month it is charged; this month when left out */
  from?: string
}
