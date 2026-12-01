export interface AttendanceRecord {
  childId: string
  childName: string
  status: 'present' | 'absent' | 'late' | null
  note?: string | null
  markedAt?: string | null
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
  /** money given back; the invoice itself stays paid */
  refunds?: InvoiceRefund[]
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
  type: 'created' | 'status_changed' | 'ignored' | 'reminder_sent' | 'refunded'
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
