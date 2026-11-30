import type { OrgBranding } from './types'
import type {
  CreateOrgPostInput,
  OrgPost,
  OrgPostPage,
  PhotoConsents,
  PhotoEligibility,
  PostEngagement,
  ReplyMessage,
  ReplyThread,
} from './orgPosts'
import { captureClientException } from '@/lib/sentryClient'

const API_BASE_URL =
  (typeof window !== 'undefined'
    ? process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:3101'
    : process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:3101'
  ).replace(/\/+$/, '') + '/v1'

// Types
export interface ImportChildRowData {
  firstName: string
  lastName?: string
  dateOfBirth?: string
  gender?: string
  groupLabel?: string
  expectedParentName?: string
  contactPhone?: string
  contactEmail?: string
}

export interface ImportChildRow {
  row: number
  data: ImportChildRowData
  valid: boolean
  error?: string
}

export interface SpecialistProfile {
  uid: string
  email: string
  name: string
  organizations: Array<{
    orgId: string
    orgName: string
    country?: string | null
    city?: string | null
    categories?: string[] | null
    description?: string | null
    address?: string | null
    contactPhone?: string | null
    whatsappNumber?: string | null
    websiteUrl?: string | null
    logoUrl?: string | null
    coverImageUrl?: string | null
    logoPositionX?: number | null
    logoPositionY?: number | null
    logoScale?: number | null
    coverPositionX?: number | null
    coverPositionY?: number | null
    coverScale?: number | null
    isPublicMarketplaceEnabled?: boolean
    role: 'admin' | 'specialist' | 'independent_specialist'
    /** Product tier: 'nuroo' ($15) | 'nuroo_business' ($50). Null = legacy (treat as business) */
    nurooPlan?: 'nuroo' | 'nuroo_business' | null
  }>
}

export interface ParentJoinLinkView {
  link: { code: string; url: string; enabled: boolean; requireApproval: boolean } | null
  pendingCount: number
}

type JoinRequestReason =
  | 'approval_required'
  | 'ambiguous_match'
  | 'already_connected'
  | 'limit_reached'

export interface JoinRequestItem {
  id: string
  parentName: string
  parentEmail: string
  childName: string
  dateOfBirth: string
  reason: JoinRequestReason | string
  suggestedChild: { id: string; name: string } | null
  createdAt: string | null
}

export interface ChildSummary {
  id: string
  name: string
  parentId?: string | null
  age?: number
  speechStepId?: string
  speechStepNumber?: number
  lastActiveDate?: string
  completedTasksCount: number
}

interface ParentInfo {
  uid: string
  displayName?: string
  email?: string
  linkedAt?: string
}

export interface ChildDetail extends ChildSummary {
  organizationId: string
  parentInfo?: ParentInfo
  recentTasks: Array<{
    id: string
    title: string
    status: 'completed' | 'pending' | 'in-progress'
    completedAt?: string
  }>
}

interface SpecialistNote {
  id: string
  childId: string
  orgId: string
  specialistId: string
  specialistName: string
  text: string
  tags?: string[]
  visibleToParent?: boolean
  createdAt: string
  updatedAt: string
}

export interface ChildTask {
  id: string
  title: string
  description: string | null
  status: 'pending' | 'completed'
  createdBy: string | null
  createdAt: string | null
  updatedAt: string | null
  completedAt: string | null
  submissionText: string | null
  fileUrl: string | null
  submittedAt: string | null
  submissionStatus?: 'pending' | 'submitted' | 'graded'
  grade?: 'approved' | 'needs_revision' | null
  feedback?: string | null
  feedbackAt?: string | null
  groupAssignmentId?: string | null
}

type ChildTaskResponse = ChildTask & {
  createdAt: string
  updatedAt: string
}

interface ActivityDay {
  date: string
  tasksAttempted: number
  tasksCompleted: number
  feedback?: { mood: 'good' | 'ok' | 'hard'; comment?: string; timestamp: string }
}

export type TimelineResponse = { days: ActivityDay[] }

export interface Branch {
  id: string
  name: string
  address?: string | null
  phone?: string | null
  contactPerson?: string | null
  description?: string | null
  photoUrl?: string | null
  createdAt?: string | null
}

export type LeadStatus = 'new' | 'contacted' | 'trial_booked' | 'active_client' | 'lost'

/** Enterprise branch-level role label — informational, paired with a member's branchId. */
export type BranchRole = 'branch_admin' | 'admissions_manager' | 'finance_manager' | 'teacher'

export const BRANCH_ROLE_LABELS: Record<BranchRole, string> = {
  branch_admin: 'Администратор филиала',
  admissions_manager: 'Менеджер по заявкам',
  finance_manager: 'Финансовый менеджер',
  teacher: 'Преподаватель',
}

export interface Lead {
  id: string
  orgId: string
  branchId: string | null
  parentName: string
  phone: string
  email?: string | null
  childName?: string | null
  childAge?: string | null
  programInterest?: string | null
  message?: string | null
  source: 'marketplace' | 'manual' | 'referral'
  status: LeadStatus
  assignedTo?: string | null
  notes?: string | null
  createdAt: string | null
  updatedAt: string | null
}

export interface LeadBranchStat {
  branchId: string | null
  branchName: string
  total: number
  byStatus: Record<string, number>
  conversionRate: number
}

export interface AttendanceRecord {
  childId: string
  childName: string
  status: 'present' | 'absent' | 'late' | null
  note?: string | null
  markedAt?: string | null
}

interface FeeRecord {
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

export interface ActivityFeedItem {
  id: string
  type:
    | 'specialist_note'
    | 'parent_comment'
    | 'assignment_created'
    | 'assignment_completed'
    | 'assignment_reviewed'
    | 'progress_update'
    | 'intake_form_completed'
    | 'system_event'
  visibility: 'internal' | 'parent_visible'
  authorId: string
  authorRole: 'parent' | 'specialist' | 'admin' | 'org_admin' | 'system'
  authorName: string
  title?: string
  body: string
  relatedEntityType?: string
  relatedEntityId?: string
  /** Number of comments/replies on this feed item */
  commentCount?: number
  /** True when at least one parent has replied to this item */
  hasParentComment?: boolean
  /** ISO string of the most recent parent comment */
  lastParentCommentAt?: string
  /** Contains current user id when this item is unread for the signed-in user */
  unreadBy?: string[]
  metadata?: {
    conversationId?: string
    messageId?: string
    specialistId?: string
    [key: string]: unknown
  }
  createdAt: string
  updatedAt: string
}

export interface ActivityComment {
  id: string
  feedItemId: string
  authorId: string
  authorRole: 'parent' | 'specialist' | 'admin' | 'org_admin'
  authorName: string
  body: string
  visibility: 'internal' | 'parent_visible'
  createdAt: string
}

export interface NotificationItem {
  id: string
  type: string
  category: string
  title: string
  body: string
  read: boolean
  createdAt: string | Date | null
  metadata?: {
    childId?: string
    taskId?: string
    orgId?: string
    deepLink?: string
    specialistId?: string
    parentId?: string
  }
}

interface ActivityFeedResponse {
  items: ActivityFeedItem[]
  nextCursor?: string
}

export interface NotificationPreferences {
  allEnabled: boolean
  pushEnabled: boolean
  inAppEnabled: boolean
  categories: {
    assignments: boolean
    messages: boolean
    reminders: boolean
    progressUpdates: boolean
    organizationUpdates: boolean
    billingUpdates: boolean
  }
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

// ── Guardians ─────────────────────────────────────────────────────────────────

export interface Guardian {
  id: string
  fullName: string
  relationship: 'mother' | 'father' | 'guardian' | 'other'
  phone?: string
  whatsapp?: string
  email?: string
  address?: string
  preferredContactMethod?: 'phone' | 'whatsapp' | 'email'
  isPrimaryContact?: boolean
  isEmergencyContact?: boolean
  appUserId?: string
  createdAt?: string
  updatedAt?: string
}

export interface GuardianInput {
  fullName: string
  relationship: 'mother' | 'father' | 'guardian' | 'other'
  phone?: string
  whatsapp?: string
  email?: string
  preferredContactMethod?: 'phone' | 'whatsapp' | 'email'
  isPrimaryContact?: boolean
  isEmergencyContact?: boolean
}

// ── Child Intake Form ─────────────────────────────────────────────────────────

export interface ChildIntakeForm {
  // 1. General info
  childFullName?: string
  dateOfBirth?: string
  ageText?: string
  homeAddress?: string
  contactPhone?: string
  filledBy?: 'mother' | 'father' | 'guardian' | 'other'
  filledByOther?: string
  // 2. Complaints
  mainConcerns?: string
  firstNoticedAt?: string
  previousSpecialists?: string[]
  previousSpecialistsOther?: string
  // 3. Pregnancy
  motherAgeAtPregnancy?: number
  pregnancyNumber?: string
  pregnancyComplications?: boolean
  pregnancyFactors?: string[]
  pregnancyFactorsOther?: string
  pregnancyHospitalizations?: string
  gestationWeeks?: number
  // 4. Birth
  birthTypes?: string[]
  birthComplications?: boolean
  birthFactors?: string[]
  birthFactorsOther?: string
  weightAtBirth?: string
  heightAtBirth?: string
  apgarScore?: string
  criedImmediately?: boolean
  neededResuscitation?: boolean
  inIncubator?: boolean
  daysInHospital?: number
  // 5a. Motor
  heldHeadAt?: string
  rolledOverAt?: string
  satAt?: string
  crawledAt?: string
  stoodAt?: string
  walkedAt?: string
  toneIssues?: boolean
  neurologistBefore3?: boolean
  // 5b. Speech
  cooingAt?: string
  babblingAt?: string
  firstWordsAt?: string
  phraseSpeechAt?: string
  speechRegression?: boolean
  understandsSpeech?: 'well' | 'partially' | 'poorly'
  usesGestures?: boolean
  hasEcholalia?: boolean
  speechFeatures?: string[]
  // 5c. Social
  eyeContact?: 'yes' | 'rarely' | 'no'
  respondsToName?: 'yes' | 'sometimes' | 'no'
  likedCommunication?: boolean
  playedRoleGames?: boolean
  behaviorFeatures?: string[]
  behaviorFeaturesOther?: string
  // 6. Health
  healthConditions?: string[]
  healthConditionsOther?: string
  hospitalizations?: string
  longTermMedications?: string
  // 7. Nutrition & sleep
  breastfed?: boolean
  breastfedUntil?: string
  feedingDifficulties?: boolean
  selectiveEating?: boolean
  sleepDisorders?: boolean
  sleepDisordersDescription?: string
  // 8. Family history
  familyConditions?: string[]
  familyConditionsOther?: string
  familyConditionsWho?: string
  // 9. Institutions
  attendedInstitutions?: string[]
  adaptationDescription?: string
  groupDifficulties?: string
  // 10. Self-care
  selfCareSkills?: string[]
  // 11. Additional
  additionalInfo?: string
  // Who wrote it down, when someone other than the parent filled it in
  infoSource?: 'parent_words' | 'documents' | 'specialist_observation'
  sourceNote?: string
  // Metadata
  filledAt?: string | null
  updatedAt?: string | null
  filledByParentUid?: string
  completedByStaffUid?: string
  lastEditedBy?: string
  lastEditedByRole?: 'parent' | 'specialist' | 'org_admin'
  lastEditedAt?: string | null
  /** only for the save: marks the questionnaire as completed */
  submitted?: boolean
}

/** One entry in the history of changes to a child's questionnaire. */
export interface IntakeHistoryEntry {
  id: string
  at: string | null
  byUid: string | null
  byName: string
  byRole: 'specialist' | 'org_admin' | null
  /** answer by answer: what it was and what it became */
  changes: Record<string, { from: unknown; to: unknown }>
  infoSource: 'parent_words' | 'documents' | 'specialist_observation' | null
  sourceNote: string | null
  completed: boolean
}

interface ImprovedInstructionResult {
  title: string
  description: string
  instructions: string[]
  parentTip: string
  expectedResult: string
}

// Cache entry type
interface CacheEntry<T> {
  data: T
  timestamp: number
  ttl: number
}

// In-flight request tracking to prevent duplicate requests
const inFlightRequests = new Map<string, Promise<unknown>>()

// Simple in-memory cache for API responses
class ApiCache {
  private cache = new Map<string, CacheEntry<unknown>>()

  // Cache TTLs in milliseconds
  private static TTL = {
    profile: 5 * 60 * 1000,
    superAdmin: 5 * 60 * 1000,
    children: 2 * 60 * 1000,
    childDetail: 90 * 1000,
    organizations: 3 * 60 * 1000,
    reports: 3 * 60 * 1000,
    branches: 3 * 60 * 1000,
    notifications: 60 * 1000,
    unreadCount: 60 * 1000,
    content: 5 * 60 * 1000,
    groups: 2 * 60 * 1000,
    assignment: 90 * 1000,
    default: 90 * 1000,
  }

  get<T>(key: string): T | null {
    const entry = this.cache.get(key)
    if (!entry) return null

    const now = Date.now()
    if (now - entry.timestamp > entry.ttl) {
      this.cache.delete(key)
      return null
    }

    return entry.data as T
  }

  set<T>(key: string, data: T, ttlKey?: keyof typeof ApiCache.TTL): void {
    const ttl = ttlKey ? ApiCache.TTL[ttlKey] : ApiCache.TTL.default
    this.cache.set(key, { data, timestamp: Date.now(), ttl })
  }

  invalidate(pattern?: string): void {
    if (!pattern) {
      this.cache.clear()
      inFlightRequests.clear()
      return
    }
    const keys = Array.from(this.cache.keys())
    keys.forEach((key) => {
      if (key.includes(pattern)) {
        this.cache.delete(key)
      }
    })
    const inFlightKeys = Array.from(inFlightRequests.keys())
    inFlightKeys.forEach((key) => {
      if (key.includes(pattern)) {
        inFlightRequests.delete(key)
      }
    })
  }

  // Invalidate on mutations
  invalidateOnMutation(endpoint: string): void {
    if (endpoint.includes('/notes')) {
      this.invalidate('/notes')
    } else if (endpoint.includes('/children')) {
      this.invalidate('/children')
    } else if (endpoint.includes('/invites')) {
      this.invalidate('/invites')
    } else if (endpoint.includes('/organizations')) {
      this.invalidate('/organizations')
    } else if (endpoint.includes('/groups')) {
      this.invalidate('/groups')
    }
  }
}

const cache = new ApiCache()

function reportApiError(
  error: unknown,
  endpoint: string,
  options: RequestInit,
  extra?: Record<string, unknown>
) {
  captureClientException(error, {
    tags: {
      surface: 'b2b-api-client',
      method: options.method ?? 'GET',
    },
    extra: {
      endpoint: endpoint.split('?')[0],
      ...extra,
    },
  })
}

export class ApiError extends Error {
  status: number
  code?: string

  constructor(message: string, status: number, code?: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

// API Client with caching and request deduplication
export class ApiClient {
  private baseUrl: string
  private token: string | null = null
  private tokenProvider: ((forceRefresh?: boolean) => Promise<string | null>) | null = null

  constructor(baseUrl = API_BASE_URL) {
    this.baseUrl = baseUrl
  }

  setTokenProvider(provider: ((forceRefresh?: boolean) => Promise<string | null>) | null) {
    this.tokenProvider = provider
  }

  setToken(token: string | null) {
    const tokenChanged = this.token !== token
    this.token = token
    if (tokenChanged) {
      cache.invalidate()
    }
  }

  private async resolveToken(forceRefresh = false) {
    if (!this.tokenProvider) return this.token
    const nextToken = await this.tokenProvider(forceRefresh).catch(() => null)
    if (nextToken && nextToken !== this.token) {
      this.setToken(nextToken)
    }
    return nextToken || this.token
  }

  async request<T>(endpoint: string, options: RequestInit = {}, retryAuth = true): Promise<T> {
    if (!this.token) {
      await this.resolveToken(false)
    }

    const headers = new Headers(options.headers)
    if (options.body !== undefined && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json')
    }
    if (this.token) headers.set('Authorization', `Bearer ${this.token}`)

    const url = `${this.baseUrl}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`
    let response: Response
    try {
      // `no-store`: every call here is user-specific. Without it the browser's
      // HTTP cache (keyed by URL only, not by the Authorization header) can
      // answer `GET /me` for a freshly signed-in user with the PREVIOUS
      // user's cached response — the "I switched accounts and it logged me
      // back into the old profile" bug. This client has its own in-memory
      // cache (cleared whenever the token changes) for the speed-up.
      response = await fetch(url, { cache: 'no-store', ...options, headers })
    } catch (error) {
      reportApiError(error, endpoint, options, { failureType: 'network' })
      throw error
    }

    if (response.status === 401 && retryAuth && this.tokenProvider) {
      const previousToken = this.token
      const refreshedToken = await this.resolveToken(true)
      if (refreshedToken && refreshedToken !== previousToken) {
        return this.request<T>(endpoint, options, false)
      }
    }

    if (!response.ok) {
      const error = await response.json().catch(() => ({ error: `HTTP ${response.status}` }))
      const apiError = new ApiError(
        error.error || 'API request failed',
        response.status,
        error.code
      )
      if (response.status >= 500) {
        reportApiError(apiError, endpoint, options, {
          failureType: 'http',
          status: response.status,
          code: error.code,
        })
      }
      throw apiError
    }

    return response.json()
  }

  // Cached GET request with deduplication
  private async cachedRequest<T>(
    endpoint: string,
    cacheKey: string,
    ttlKey?:
      | 'profile'
      | 'superAdmin'
      | 'children'
      | 'childDetail'
      | 'organizations'
      | 'reports'
      | 'branches'
      | 'notifications'
      | 'unreadCount'
      | 'content'
      | 'groups'
      | 'assignment'
      | 'default'
  ): Promise<T> {
    // Check cache first
    const cached = cache.get<T>(cacheKey)
    if (cached) return cached

    // Check for in-flight request to prevent duplicates
    const inFlight = inFlightRequests.get(cacheKey)
    if (inFlight) {
      return inFlight as Promise<T>
    }

    // Make the request
    const requestPromise = this.request<T>(endpoint)
      .then((data) => {
        if (inFlightRequests.get(cacheKey) === requestPromise) {
          cache.set(cacheKey, data, ttlKey)
          inFlightRequests.delete(cacheKey)
        }
        return data
      })
      .catch((error) => {
        if (inFlightRequests.get(cacheKey) === requestPromise) {
          inFlightRequests.delete(cacheKey)
        }
        throw error
      })

    inFlightRequests.set(cacheKey, requestPromise)
    return requestPromise
  }

  // Auth & Profile
  async getMe() {
    return this.cachedRequest<SpecialistProfile>('/me', 'profile:me', 'profile')
  }

  async createProfile(name?: string) {
    cache.invalidate('profile')
    return this.request<{ ok: boolean; specialist: SpecialistProfile }>('/me', {
      method: 'POST',
      body: JSON.stringify({ name }),
    })
  }

  async getSession() {
    return this.request<{ ok: boolean; hasOrg: boolean; orgId?: string }>('/session')
  }

  async getBillingStatus(orgId: string) {
    return this.request<BillingStatusResponse>(`/orgs/${orgId}/billing/status`)
  }

  async startTrial(
    orgId: string
  ): Promise<{ ok: boolean; trialEndsAt?: string; alreadyTrialing?: boolean }> {
    cache.invalidate()
    return this.request<{ ok: boolean; trialEndsAt?: string; alreadyTrialing?: boolean }>(
      `/orgs/${orgId}/billing/start-trial`,
      { method: 'POST', body: JSON.stringify({}) }
    )
  }

  async createStripeCheckout(orgId: string, planId: string): Promise<{ ok: boolean; url: string }> {
    cache.invalidate()
    const successUrl = `${typeof window !== 'undefined' ? window.location.origin : ''}/b2b/billing?stripe=success`
    const cancelUrl = `${typeof window !== 'undefined' ? window.location.origin : ''}/b2b/billing?stripe=cancel`
    return this.request<{ ok: boolean; url: string }>(`/orgs/${orgId}/billing/checkout`, {
      method: 'POST',
      body: JSON.stringify({ planId, successUrl, cancelUrl }),
    })
  }

  async createBillingPortalSession(orgId: string): Promise<{ ok: boolean; url: string }> {
    // returnUrl is required by the backend schema (400 without it) — it was
    // previously sent as an empty body, so this call always failed validation.
    const returnUrl = `${typeof window !== 'undefined' ? window.location.origin : ''}/b2b/billing`
    return this.request<{ ok: boolean; url: string }>(`/orgs/${orgId}/billing/portal`, {
      method: 'POST',
      body: JSON.stringify({ returnUrl }),
    })
  }

  async cancelSubscription(orgId: string): Promise<{ ok: boolean }> {
    cache.invalidate()
    return this.request<{ ok: boolean }>(`/orgs/${orgId}/billing/cancel`, {
      method: 'POST',
      body: JSON.stringify({}),
    })
  }

  async resumeSubscription(orgId: string): Promise<{ ok: boolean }> {
    cache.invalidate()
    return this.request<{ ok: boolean }>(`/orgs/${orgId}/billing/resume`, {
      method: 'POST',
      body: JSON.stringify({}),
    })
  }

  async getInvoices(
    orgId: string,
    params?: { parentId?: string; status?: string; branchId?: string }
  ): Promise<{ ok: boolean; invoices: Invoice[] }> {
    const qs = new URLSearchParams()
    if (params?.parentId) qs.set('parentId', params.parentId)
    if (params?.status) qs.set('status', params.status)
    if (params?.branchId) qs.set('branchId', params.branchId)
    const query = qs.toString() ? `?${qs}` : ''
    return this.cachedRequest<{ ok: boolean; invoices: Invoice[] }>(
      `/orgs/${orgId}/invoices${query}`,
      `invoices:${orgId}:${query}`,
      'default'
    )
  }

  async getReconciliation(orgId: string): Promise<ReconciliationOverview> {
    const res = await this.request<{ ok: boolean } & ReconciliationOverview>(
      `/orgs/${orgId}/billing/reconciliation`
    )
    return { lastRun: res.lastRun, incidents: res.incidents }
  }

  async reconcileNow(orgId: string): Promise<ReconciliationRun> {
    const res = await this.request<{ ok: boolean; result: ReconciliationRun }>(
      `/orgs/${orgId}/billing/reconcile`,
      { method: 'POST' }
    )
    return res.result
  }

  async resolvePaymentIncident(orgId: string, incidentId: string): Promise<void> {
    await this.request(`/orgs/${orgId}/billing/incidents/${incidentId}/resolve`, { method: 'POST' })
  }

  async getBillingReminders(orgId: string): Promise<{ enabled: boolean; schedule: number[] }> {
    const res = await this.request<{ ok: boolean; enabled: boolean; schedule: number[] }>(
      `/orgs/${orgId}/billing/reminders`
    )
    return { enabled: res.enabled, schedule: res.schedule }
  }

  async setBillingReminders(orgId: string, enabled: boolean): Promise<void> {
    await this.request(`/orgs/${orgId}/billing/reminders`, {
      method: 'PUT',
      body: JSON.stringify({ enabled }),
    })
  }

  async getInvoiceSummary(
    orgId: string,
    params: { from: string; to: string; branchId?: string }
  ): Promise<{ summary: InvoiceSummary; truncated: boolean }> {
    const qs = new URLSearchParams({ from: params.from, to: params.to })
    if (params.branchId) qs.set('branchId', params.branchId)
    const res = await this.request<{ ok: boolean; summary: InvoiceSummary; truncated: boolean }>(
      `/orgs/${orgId}/invoices/summary?${qs}`
    )
    return { summary: res.summary, truncated: res.truncated }
  }

  /** The invoices of a period as a spreadsheet file, ready to be saved. */
  async downloadInvoicesCsv(
    orgId: string,
    params: InvoiceExportParams,
    retryAuth = true
  ): Promise<{ blob: Blob; filename: string }> {
    if (!this.token) await this.resolveToken(false)
    const qs = new URLSearchParams({ from: params.from, to: params.to })
    if (params.basis) qs.set('basis', params.basis)
    if (params.branchId) qs.set('branchId', params.branchId)
    if (params.lang) qs.set('lang', params.lang)

    const headers = new Headers()
    if (this.token) headers.set('Authorization', `Bearer ${this.token}`)
    const response = await fetch(`${this.baseUrl}/orgs/${orgId}/invoices/export?${qs}`, {
      cache: 'no-store',
      headers,
    })

    if (response.status === 401 && retryAuth && this.tokenProvider) {
      const previous = this.token
      const refreshed = await this.resolveToken(true)
      if (refreshed && refreshed !== previous) return this.downloadInvoicesCsv(orgId, params, false)
    }
    if (!response.ok) {
      const error = await response.json().catch(() => ({ error: `HTTP ${response.status}` }))
      throw new ApiError(error.error || 'Export failed', response.status, error.code)
    }
    const named = /filename="([^"]+)"/.exec(response.headers.get('Content-Disposition') ?? '')
    return {
      blob: await response.blob(),
      filename: named?.[1] ?? `nuroo-invoices_${params.from}_${params.to}.csv`,
    }
  }

  async getInvoiceEvents(orgId: string, invoiceId: string): Promise<InvoiceEvent[]> {
    const res = await this.request<{ ok: boolean; events: InvoiceEvent[] }>(
      `/orgs/${orgId}/invoices/${invoiceId}/events`
    )
    return res.events
  }

  async createInvoice(
    orgId: string,
    data: CreateInvoiceInput
  ): Promise<{ ok: boolean; invoice: Invoice }> {
    cache.invalidate(`invoices:${orgId}`)
    return this.request<{ ok: boolean; invoice: Invoice }>(`/orgs/${orgId}/invoices`, {
      method: 'POST',
      body: JSON.stringify(data),
    })
  }

  /**
   * Records a refund that was made outside Nuroo (in Finik's cabinet, in cash, by transfer).
   * `requestId` stays the same for one attempt, so a second click records nothing new.
   */
  async recordRefund(
    orgId: string,
    invoiceId: string,
    data: { requestId: string; amount: number; reason: string; method: RefundMethod }
  ): Promise<{ ok: boolean; invoice: Invoice; duplicate: boolean }> {
    cache.invalidate(`invoices:${orgId}`)
    return this.request<{ ok: boolean; invoice: Invoice; duplicate: boolean }>(
      `/orgs/${orgId}/invoices/${invoiceId}/refunds`,
      { method: 'POST', body: JSON.stringify(data) }
    )
  }

  async getInvoiceReceipt(orgId: string, invoiceId: string): Promise<InvoiceReceipt> {
    const res = await this.request<{ ok: boolean; receipt: InvoiceReceipt }>(
      `/orgs/${orgId}/invoices/${invoiceId}/receipt`
    )
    return res.receipt
  }

  async cancelInvoice(
    orgId: string,
    invoiceId: string
  ): Promise<{ ok: boolean; invoice: Invoice }> {
    cache.invalidate(`invoices:${orgId}`)
    return this.request<{ ok: boolean; invoice: Invoice }>(
      `/orgs/${orgId}/invoices/${invoiceId}/cancel`,
      { method: 'PATCH' }
    )
  }

  async getBillingProfiles(
    orgId: string,
    params?: { childId?: string }
  ): Promise<{ ok: boolean; profiles: ChildBillingProfile[] }> {
    const qs = new URLSearchParams()
    if (params?.childId) qs.set('childId', params.childId)
    const query = qs.toString() ? `?${qs}` : ''
    return this.cachedRequest<{ ok: boolean; profiles: ChildBillingProfile[] }>(
      `/orgs/${orgId}/billing/profiles${query}`,
      `billing:profiles:${orgId}:${query}`,
      'default'
    )
  }

  async createBillingProfile(
    orgId: string,
    data: CreateBillingProfileInput
  ): Promise<{ ok: boolean; profile: ChildBillingProfile }> {
    return this.request<{ ok: boolean; profile: ChildBillingProfile }>(
      `/orgs/${orgId}/billing/profiles`,
      { method: 'POST', body: JSON.stringify(data) }
    )
  }

  async updateBillingProfile(
    orgId: string,
    profileId: string,
    updates: Partial<
      Pick<CreateBillingProfileInput, 'amount' | 'dueDayOfMonth' | 'note'> & {
        status: 'active' | 'paused' | 'canceled'
      }
    >
  ): Promise<{ ok: boolean; profile: ChildBillingProfile }> {
    return this.request<{ ok: boolean; profile: ChildBillingProfile }>(
      `/orgs/${orgId}/billing/profiles/${profileId}`,
      { method: 'PATCH', body: JSON.stringify(updates) }
    )
  }

  async generateMonthlyInvoices(
    orgId: string
  ): Promise<{ ok: boolean; result: { created: number; skipped: number; failed: number } }> {
    return this.request<{
      ok: boolean
      result: { created: number; skipped: number; failed: number }
    }>(`/orgs/${orgId}/billing/generate-monthly-invoices`, {
      method: 'POST',
      body: JSON.stringify({}),
    })
  }

  async markOverdueInvoices(orgId: string): Promise<{ ok: boolean; result: { marked: number } }> {
    return this.request<{ ok: boolean; result: { marked: number } }>(
      `/orgs/${orgId}/billing/mark-overdue`,
      { method: 'POST', body: JSON.stringify({}) }
    )
  }

  async getPaymentProviders(orgId: string): Promise<{
    providers?: {
      finik?: {
        enabled: boolean
        merchantId?: string
        secretKeySet?: boolean
        configuredAt?: string
      }
    }
  }> {
    return this.cachedRequest(
      `/orgs/${orgId}/payment-providers`,
      `payment-providers:${orgId}`,
      'default'
    )
  }

  async configureFinik(orgId: string, data: { merchantId: string }): Promise<{ ok: boolean }> {
    return this.request<{ ok: boolean }>(`/orgs/${orgId}/payment-providers/finik`, {
      method: 'POST',
      body: JSON.stringify(data),
    })
  }

  async verifyPayment(paymentId: string) {
    return this.request<{
      ok: boolean
      payment: { id: string; status: string; planId: string; amount: number; currency: string }
      error?: string
    }>(`/payments/${paymentId}/verify`)
  }

  async acceptInvite(code: string) {
    cache.invalidate()
    return this.request<{ ok: boolean; orgId: string; role: string; orgName: string }>(
      '/invites/accept',
      { method: 'POST', body: JSON.stringify({ code }) }
    )
  }

  /**
   * Public staff-invite lookup (no auth): organization name and role for an
   * invite code, so the registration page can say where the person is being
   * invited. Resolves to null for any invalid/expired/used code.
   */
  async previewInvite(code: string): Promise<{ orgName: string; role: string } | null> {
    try {
      const response = await fetch(`${this.baseUrl}/invites/preview/${encodeURIComponent(code)}`)
      if (!response.ok) return null
      const data = await response.json()
      return data?.ok ? { orgName: data.orgName, role: data.role } : null
    } catch {
      return null
    }
  }

  // Children
  async getChildren(orgId: string) {
    return this.cachedRequest<ChildSummary[]>(
      `/orgs/${orgId}/children`,
      `children:${orgId}`,
      'children'
    )
  }

  async getChildDetail(orgId: string, childId: string) {
    return this.cachedRequest<ChildDetail>(
      `/orgs/${orgId}/children/${childId}`,
      `child:${orgId}:${childId}`,
      'childDetail'
    )
  }

  async updateChildName(orgId: string, childId: string, fullName: string) {
    cache.invalidate(`children:${orgId}`)
    cache.invalidate(`child:${orgId}:${childId}`)
    return this.request<{ ok: boolean; profile: { fullName: string } }>(
      `/orgs/${orgId}/children/${childId}/profile`,
      {
        method: 'PATCH',
        body: JSON.stringify({ fullName }),
      }
    )
  }

  async removeChild(orgId: string, childId: string) {
    cache.invalidate(`children:${orgId}`)
    cache.invalidate(`child:${orgId}:${childId}`)
    return this.request<{ ok: boolean; childId: string; groupsCleaned: number }>(
      `/orgs/${orgId}/children/${childId}`,
      { method: 'DELETE' }
    )
  }

  async getTimeline(orgId: string, childId: string, days = 30) {
    return this.cachedRequest<{ days: ActivityDay[] }>(
      `/orgs/${orgId}/children/${childId}/timeline?days=${days}`,
      `timeline:${orgId}:${childId}:${days}`,
      'default'
    )
  }

  // Notes
  async getNotes(orgId: string, childId: string) {
    return this.cachedRequest<SpecialistNote[]>(
      `/orgs/${orgId}/children/${childId}/notes`,
      `notes:${orgId}:${childId}`,
      'default'
    )
  }

  async createNote(
    orgId: string,
    childId: string,
    text: string,
    tags?: string[],
    visibleToParent = true
  ) {
    cache.invalidate(`notes:${orgId}:${childId}`)
    return this.request<SpecialistNote>(`/orgs/${orgId}/children/${childId}/notes`, {
      method: 'POST',
      body: JSON.stringify({ text, tags, visibleToParent }),
    })
  }

  // Child tasks (assignments from specialist to parent)
  async getChildTasks(orgId: string, childId: string) {
    return this.cachedRequest<{ tasks: ChildTask[] }>(
      `/orgs/${orgId}/children/${childId}/tasks`,
      `childTasks:${orgId}:${childId}`,
      'default'
    )
  }

  async createChildTask(
    orgId: string,
    childId: string,
    payload: { title: string; description?: string }
  ) {
    cache.invalidate(`childTasks:${orgId}:${childId}`)
    cache.invalidate(`child:${orgId}:${childId}`)
    return this.request<ChildTaskResponse>(`/orgs/${orgId}/children/${childId}/tasks`, {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  }

  async reviewChildTask(
    orgId: string,
    childId: string,
    taskId: string,
    payload: { grade: 'approved' | 'needs_revision'; feedback?: string }
  ) {
    cache.invalidate(`childTasks:${orgId}:${childId}`)
    cache.invalidate(`child:${orgId}:${childId}`)
    return this.request<{ ok: boolean; task: ChildTask }>(
      `/orgs/${orgId}/children/${childId}/tasks/${taskId}/review`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    )
  }

  // Team
  async getTeam(orgId: string) {
    return this.cachedRequest<
      Array<{
        uid: string
        email: string
        name: string
        role: 'admin' | 'specialist'
        joinedAt: string
        branchId: string | null
        branchRole: BranchRole | null
      }>
    >(`/orgs/${orgId}/team`, `team:${orgId}`, 'default')
  }

  async removeMember(orgId: string, uid: string) {
    cache.invalidate(`team:${orgId}`)
    return this.request<{ ok: boolean }>(`/orgs/${orgId}/members/${uid}`, { method: 'DELETE' })
  }

  async updateMemberRole(orgId: string, uid: string, role: 'org_admin' | 'specialist') {
    cache.invalidate(`team:${orgId}`)
    return this.request<{ ok: boolean; role: string }>(`/orgs/${orgId}/members/${uid}`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    })
  }

  async assignMemberBranch(
    orgId: string,
    uid: string,
    data: { branchId: string | null; branchRole?: BranchRole | null }
  ) {
    cache.invalidate(`team:${orgId}`)
    return this.request<{ ok: boolean; branchId: string | null; branchRole: BranchRole | null }>(
      `/orgs/${orgId}/members/${uid}/branch`,
      {
        method: 'PATCH',
        body: JSON.stringify(data),
      }
    )
  }

  // Invites
  async createInvite(
    orgId: string,
    options?: { role?: string; maxUses?: number; expiresInDays?: number }
  ) {
    cache.invalidate('invites')
    return this.request<{ ok: boolean; inviteCode: string; expiresAt: string }>(
      `/orgs/${orgId}/invites`,
      {
        method: 'POST',
        body: JSON.stringify({
          role: options?.role || 'specialist',
          maxUses: options?.maxUses,
          expiresInDays: options?.expiresInDays || 30,
        }),
      }
    )
  }

  // Ownership transfer (owner only): one-time code the new owner redeems via acceptInvite
  async getOrgTransfer(orgId: string) {
    return this.request<{ ok: boolean; transfer: { code: string; expiresAt: string } | null }>(
      `/orgs/${orgId}/transfer`
    )
  }

  async createOrgTransfer(orgId: string) {
    return this.request<{ ok: boolean; transfer: { code: string; expiresAt: string } }>(
      `/orgs/${orgId}/transfer`,
      { method: 'POST' }
    )
  }

  async cancelOrgTransfer(orgId: string) {
    return this.request<{ ok: boolean }>(`/orgs/${orgId}/transfer`, { method: 'DELETE' })
  }

  // Self-serve: create org and become org admin
  async createMyOrganization(
    name: string,
    country?: string,
    plan?: 'nuroo' | 'nuroo_business',
    specializations?: string[],
    type?: 'kindergarten' | 'development_center' | 'school' | 'specialist' | 'other'
  ) {
    cache.invalidate('profile')
    cache.invalidate('organizations')
    return this.request<{ ok: boolean; orgId: string; name: string; country: string | null }>(
      '/orgs',
      {
        method: 'POST',
        body: JSON.stringify({ name, country, plan, specializations, type }),
      }
    )
  }

  async updateOrganization(
    orgId: string,
    updates: {
      name?: string
      country?: string
      city?: string
      categories?: string[]
      description?: string
      address?: string
      contactPhone?: string
      whatsappNumber?: string
      websiteUrl?: string
      logoUrl?: string
      coverImageUrl?: string
      logoPositionX?: number | null
      logoPositionY?: number | null
      logoScale?: number | null
      coverPositionX?: number | null
      coverPositionY?: number | null
      coverScale?: number | null
      isPublicMarketplaceEnabled?: boolean
    }
  ) {
    cache.invalidate('profile')
    cache.invalidate('organizations')
    return this.request<{
      ok: boolean
      org: {
        id: string
        name: string
        country?: string | null
        city?: string | null
        categories?: string[] | null
        description?: string | null
        address?: string | null
        contactPhone?: string | null
        whatsappNumber?: string | null
        websiteUrl?: string | null
        logoUrl?: string | null
        coverImageUrl?: string | null
        logoPositionX?: number | null
        logoPositionY?: number | null
        logoScale?: number | null
        coverPositionX?: number | null
        coverPositionY?: number | null
        coverScale?: number | null
        isPublicMarketplaceEnabled?: boolean
        createdBy: string
        createdAt: string
        isActive: boolean
        billingPlan?: string | null
      }
    }>(`/orgs/${orgId}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    })
  }

  async deleteOrganization(orgId: string) {
    cache.invalidate('profile')
    cache.invalidate('organizations')
    return this.request<{ ok: boolean }>(`/orgs/${orgId}`, {
      method: 'DELETE',
    })
  }

  async getOrgDetails(orgId: string): Promise<{ photos?: string[]; [key: string]: unknown }> {
    const res = await this.request<{ ok: boolean; org: Record<string, unknown> }>(`/orgs/${orgId}`)
    return res.org as { photos?: string[]; [key: string]: unknown }
  }

  async uploadOrganizationImage(orgId: string, file: File, kind: 'logo' | 'cover' | 'photo') {
    const formData = new FormData()
    formData.append('kind', kind)
    formData.append('media', file)

    if (!this.token) await this.resolveToken(false)
    const headers = new Headers()
    if (this.token) headers.set('Authorization', `Bearer ${this.token}`)

    const response = await fetch(`${this.baseUrl}/orgs/${orgId}/media`, {
      method: 'POST',
      body: formData,
      headers,
    })

    if (!response.ok) {
      const error = await response.json().catch(() => ({ error: `HTTP ${response.status}` }))
      throw new Error(error.error || error.message || 'Upload failed')
    }

    return response.json() as Promise<{
      ok: boolean
      kind: 'logo' | 'cover' | 'photo'
      url: string
    }>
  }

  async removeOrgPhoto(orgId: string, url: string) {
    return this.request<{ ok: boolean }>(`/orgs/${orgId}/media/photo`, {
      method: 'DELETE',
      body: JSON.stringify({ url }),
    })
  }

  async getOrgBranding(orgId: string) {
    return this.cachedRequest<{ ok: boolean; branding: OrgBranding | null }>(
      `/orgs/${orgId}/branding`,
      `branding:${orgId}`,
      'default'
    )
  }

  async updateOrgBranding(orgId: string, updates: OrgBranding) {
    cache.invalidate(`branding:${orgId}`)
    return this.request<{ ok: boolean; branding: OrgBranding | null }>(`/orgs/${orgId}/branding`, {
      method: 'PUT',
      body: JSON.stringify(updates),
    })
  }

  async createParentInvite(orgId: string) {
    cache.invalidate('invites')
    return this.request<{ ok: boolean; inviteCode: string; expiresAt: string }>(
      `/orgs/${orgId}/parent-invites`,
      {
        method: 'POST',
        body: JSON.stringify({}),
      }
    )
  }

  // Child pre-registration + personalized invite (QR/link), org-admin only
  async createChild(
    orgId: string,
    data: {
      firstName: string
      lastName?: string
      dateOfBirth?: string
      gender?: 'male' | 'female' | 'other'
      branchId?: string | null
    }
  ) {
    cache.invalidate(`children:${orgId}`)
    return this.request<{ ok: boolean; child: { id: string; name: string } }>(
      `/orgs/${orgId}/children`,
      {
        method: 'POST',
        body: JSON.stringify(data),
      }
    )
  }

  // Organization-wide parent join link (one link for the parents' WhatsApp group)
  async getParentJoinLink(orgId: string) {
    return this.request<ParentJoinLinkView>(`/orgs/${orgId}/parent-join-link`)
  }

  async createParentJoinLink(orgId: string) {
    return this.request<ParentJoinLinkView>(`/orgs/${orgId}/parent-join-link`, {
      method: 'POST',
      body: JSON.stringify({}),
    })
  }

  async rotateParentJoinLink(orgId: string) {
    return this.request<ParentJoinLinkView>(`/orgs/${orgId}/parent-join-link/rotate`, {
      method: 'POST',
      body: JSON.stringify({}),
    })
  }

  async updateParentJoinLink(
    orgId: string,
    changes: { enabled?: boolean; requireApproval?: boolean }
  ) {
    return this.request<ParentJoinLinkView>(`/orgs/${orgId}/parent-join-link`, {
      method: 'PATCH',
      body: JSON.stringify(changes),
    })
  }

  async getJoinRequests(orgId: string) {
    return this.request<{ requests: JoinRequestItem[] }>(`/orgs/${orgId}/join-requests`)
  }

  /** `childId` links the parent to an existing child; null creates a new child record. */
  async approveJoinRequest(orgId: string, requestId: string, childId: string | null) {
    cache.invalidate(`children:${orgId}`)
    return this.request<{ ok: boolean; childId: string }>(
      `/orgs/${orgId}/join-requests/${requestId}/approve`,
      { method: 'POST', body: JSON.stringify({ childId }) }
    )
  }

  async rejectJoinRequest(orgId: string, requestId: string) {
    return this.request<{ ok: boolean }>(`/orgs/${orgId}/join-requests/${requestId}/reject`, {
      method: 'POST',
      body: JSON.stringify({}),
    })
  }

  async reviewChildInviteClaim(orgId: string, childId: string, approve: boolean) {
    return this.request<{ ok: boolean; status: 'pending' | 'claimed' }>(
      `/orgs/${orgId}/children/${childId}/invite/review`,
      {
        method: 'POST',
        body: JSON.stringify({ approve }),
      }
    )
  }

  async createChildInvite(
    orgId: string,
    childId: string,
    data?: {
      groupLabel?: string
      expectedParentName?: string
      relationship?: string
      contactPhone?: string
      contactEmail?: string
    }
  ) {
    return this.request<{ ok: boolean; token: string; link: string }>(
      `/orgs/${orgId}/children/${childId}/invite`,
      {
        method: 'POST',
        body: JSON.stringify(data || {}),
      }
    )
  }

  async importChildrenPreview(orgId: string, file: File) {
    const formData = new FormData()
    formData.append('file', file)

    if (!this.token) await this.resolveToken(false)
    const headers = new Headers()
    if (this.token) headers.set('Authorization', `Bearer ${this.token}`)

    const response = await fetch(`${this.baseUrl}/orgs/${orgId}/children/import/preview`, {
      method: 'POST',
      body: formData,
      headers,
    })

    if (!response.ok) {
      const error = await response.json().catch(() => ({ error: `HTTP ${response.status}` }))
      throw new Error(error.error || error.message || 'Preview failed')
    }

    return response.json() as Promise<{
      ok: boolean
      totalRows: number
      validCount: number
      invalidCount: number
      rows: ImportChildRow[]
      planOk: boolean
      planError?: string
      maxImportable?: number
    }>
  }

  async importChildrenCommit(orgId: string, rows: ImportChildRowData[]) {
    cache.invalidate(`children:${orgId}`)
    return this.request<{
      ok: boolean
      created: { row: number; childId: string; childName: string; token: string; link: string }[]
      skipped: { row: number; error: string }[]
    }>(`/orgs/${orgId}/children/import/commit`, {
      method: 'POST',
      body: JSON.stringify({ rows }),
    })
  }

  async getChildInvite(orgId: string, childId: string) {
    return this.request<{
      ok: boolean
      invite: {
        token: string
        link: string
        status: 'pending' | 'claimed' | 'pending_review'
        groupLabel: string | null
        createdAt: unknown
        claimedAt: unknown
      } | null
    }>(`/orgs/${orgId}/children/${childId}/invite`)
  }

  // Parents & Connections
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async getParents(orgId: string) {
    return this.cachedRequest<{ ok: boolean; parents: any[] }>(
      `/orgs/${orgId}/parents`,
      `parents:${orgId}`,
      'default'
    )
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async getConnections(orgId: string) {
    return this.cachedRequest<{ ok: boolean; connections: any[]; count: number }>(
      `/orgs/${orgId}/connections`,
      `connections:${orgId}`,
      'default'
    )
  }

  async disconnectParent(orgId: string, parentUserId: string) {
    cache.invalidate(`connections:${orgId}`)
    cache.invalidate(`groups:${orgId}`)
    return this.request<{ ok: boolean; childrenUnlinked: number; groupsUpdated: number }>(
      `/orgs/${orgId}/connections/${encodeURIComponent(parentUserId)}`,
      { method: 'DELETE' }
    )
  }

  // News for parents (organization / group / one child)
  async listOrgPosts(orgId: string, opts: { cursor?: string | null; limit?: number } = {}) {
    const qs = new URLSearchParams()
    if (opts.limit) qs.set('limit', String(opts.limit))
    if (opts.cursor) qs.set('cursor', opts.cursor)
    const query = qs.toString()
    return this.request<OrgPostPage>(`/orgs/${orgId}/posts${query ? `?${query}` : ''}`)
  }

  async createOrgPost(orgId: string, input: CreateOrgPostInput) {
    return this.request<OrgPost>(`/orgs/${orgId}/posts`, {
      method: 'POST',
      body: JSON.stringify(input),
    })
  }

  async updateOrgPost(
    orgId: string,
    postId: string,
    patch: { title?: string | null; body?: string }
  ) {
    return this.request<OrgPost>(`/orgs/${orgId}/posts/${postId}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    })
  }

  async deleteOrgPost(orgId: string, postId: string) {
    return this.request<{ ok: boolean }>(`/orgs/${orgId}/posts/${postId}`, { method: 'DELETE' })
  }

  async getPostEngagement(orgId: string, postId: string) {
    return this.request<PostEngagement>(`/orgs/${orgId}/posts/${postId}/engagement`)
  }

  // Private replies from families
  async listReplyThreads(orgId: string, postId: string) {
    return this.request<{ threads: ReplyThread[] }>(`/orgs/${orgId}/posts/${postId}/threads`)
  }

  async getReplyThread(orgId: string, postId: string, parentUid: string) {
    return this.request<{ messages: ReplyMessage[] }>(
      `/orgs/${orgId}/posts/${postId}/threads/${parentUid}`
    )
  }

  async sendReply(orgId: string, postId: string, parentUid: string, body: string) {
    return this.request<ReplyMessage>(
      `/orgs/${orgId}/posts/${postId}/threads/${parentUid}/messages`,
      { method: 'POST', body: JSON.stringify({ body }) }
    )
  }

  async markReplyThreadRead(orgId: string, postId: string, parentUid: string) {
    return this.request<{ ok: boolean }>(
      `/orgs/${orgId}/posts/${postId}/threads/${parentUid}/read`,
      { method: 'POST' }
    )
  }

  // Photos in news for parents
  async uploadPostPhoto(orgId: string, file: File) {
    const formData = new FormData()
    formData.append('photo', file)

    if (!this.token) await this.resolveToken(false)
    const headers = new Headers()
    if (this.token) headers.set('Authorization', `Bearer ${this.token}`)

    const response = await fetch(`${this.baseUrl}/orgs/${orgId}/posts/media`, {
      method: 'POST',
      body: formData,
      headers,
      cache: 'no-store',
    })
    if (!response.ok) {
      const error = await response.json().catch(() => ({ error: `HTTP ${response.status}` }))
      throw new ApiError(error.error || 'Upload failed', response.status, error.code)
    }
    return response.json() as Promise<{ mediaId: string; width: number; height: number }>
  }

  /** Starts a chunked video upload. */
  async startPostVideo(
    orgId: string,
    input: { size: number; mime: string; width?: number; height?: number; duration?: number }
  ) {
    return this.request<{ uploadId: string; chunkSize: number; totalChunks: number }>(
      `/orgs/${orgId}/posts/video`,
      { method: 'POST', body: JSON.stringify(input) }
    )
  }

  async uploadPostVideoChunk(orgId: string, uploadId: string, index: number, part: Blob) {
    if (!this.token) await this.resolveToken(false)
    const headers = new Headers({ 'Content-Type': 'application/octet-stream' })
    if (this.token) headers.set('Authorization', `Bearer ${this.token}`)
    const response = await fetch(
      `${this.baseUrl}/orgs/${orgId}/posts/video/${uploadId}/chunks/${index}`,
      { method: 'POST', body: part, headers, cache: 'no-store' }
    )
    if (!response.ok) {
      const error = await response.json().catch(() => ({ error: `HTTP ${response.status}` }))
      throw new ApiError(error.error || 'Upload failed', response.status, error.code)
    }
  }

  /** Joins the parts; the poster frame (a JPEG) travels with this step. */
  async finishPostVideo(orgId: string, uploadId: string, poster: Blob | null) {
    const formData = new FormData()
    if (poster) formData.append('poster', poster, 'poster.jpg')
    if (!this.token) await this.resolveToken(false)
    const headers = new Headers()
    if (this.token) headers.set('Authorization', `Bearer ${this.token}`)
    const response = await fetch(`${this.baseUrl}/orgs/${orgId}/posts/video/${uploadId}/finish`, {
      method: 'POST',
      body: formData,
      headers,
      cache: 'no-store',
    })
    if (!response.ok) {
      const error = await response.json().catch(() => ({ error: `HTTP ${response.status}` }))
      throw new ApiError(error.error || 'Upload failed', response.status, error.code)
    }
    return response.json() as Promise<{ mediaId: string; width: number; height: number }>
  }

  async cancelPostVideo(orgId: string, uploadId: string) {
    await this.request(`/orgs/${orgId}/posts/video/${uploadId}`, { method: 'DELETE' }).catch(
      () => undefined
    )
  }

  async getPhotoEligibility(
    orgId: string,
    audience: CreateOrgPostInput['audience']
  ): Promise<PhotoEligibility> {
    return this.request<PhotoEligibility>(`/orgs/${orgId}/posts/photo-eligibility`, {
      method: 'POST',
      body: JSON.stringify({ audience }),
    })
  }

  async listPhotoConsents(orgId: string) {
    return this.request<PhotoConsents>(`/orgs/${orgId}/photo-consents`)
  }

  async setPhotoConsent(orgId: string, childId: string, granted: boolean) {
    return this.request<{ ok: boolean; granted: boolean }>(
      `/orgs/${orgId}/children/${childId}/photo-consent`,
      { method: 'PUT', body: JSON.stringify({ granted }) }
    )
  }

  // Images need the user's login, so a plain <img src> cannot load them: fetch
  // the bytes with the token and hand the page a local object URL.
  private blobUrls = new Map<string, Promise<string>>()

  /** Forget fetched pictures — call when a different person signs in. */
  clearBlobCache() {
    for (const pending of this.blobUrls.values()) {
      void pending.then((url) => URL.revokeObjectURL(url)).catch(() => undefined)
    }
    this.blobUrls.clear()
  }

  fetchImageUrl(endpoint: string): Promise<string> {
    const cached = this.blobUrls.get(endpoint)
    if (cached) return cached

    const load = async (retryAuth: boolean): Promise<string> => {
      if (!this.token) await this.resolveToken(false)
      const headers = new Headers()
      if (this.token) headers.set('Authorization', `Bearer ${this.token}`)
      const response = await fetch(`${this.baseUrl}${endpoint}`, { headers, cache: 'no-store' })
      if (response.status === 401 && retryAuth && this.tokenProvider) {
        await this.resolveToken(true)
        return load(false)
      }
      if (!response.ok) throw new ApiError('Image failed to load', response.status)
      return URL.createObjectURL(await response.blob())
    }

    const pending = load(true)
    this.blobUrls.set(endpoint, pending)
    // A failed fetch must not be remembered: the next render may retry.
    pending.catch(() => this.blobUrls.delete(endpoint))
    return pending
  }

  /** A post photo as seen by staff (the uploader, or an admin). */
  postPhotoUrl(orgId: string, mediaId: string, size: 'thumb' | 'full') {
    return this.fetchImageUrl(`/orgs/${orgId}/posts/media/${mediaId}?size=${size}`)
  }

  // Groups
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async getGroups(orgId: string) {
    return this.cachedRequest<{ ok: boolean; groups: any[]; count: number }>(
      `/orgs/${orgId}/groups`,
      `groups:${orgId}`,
      'default'
    )
  }

  async getReports(orgId: string, days = 30) {
    return this.cachedRequest<{
      ok: boolean
      days: number
      childCompletion: Array<{
        childId: string
        childName: string
        parentName: string | null
        totalTasks: number
        completedTasks: number
        percent: number
      }>
      groupCompletion: Array<{
        groupId: string
        groupName: string
        totalTasks: number
        completedTasks: number
        percent: number
        childCount: number
        specialistName?: string
        ownerId?: string
      }>
      parentActivity: Array<{
        parentUserId: string
        parentName: string
        completedLast7: number
        completedLast30: number
      }>
      topParents: Array<{
        parentUserId: string
        parentName: string
        completedLast7: number
        completedLast30: number
      }>
      lowActivity: Array<{
        parentUserId: string
        parentName: string
        completedLast7: number
        completedLast30: number
      }>
      contentActivity: {
        totalCompleted: number
        completedLast7Days: number
        completedLast30Days: number
        byChild: Array<{ childId: string; count: number }>
      }
    }>(`/orgs/${orgId}/reports?days=${days}`, `reports:${orgId}:${days}`, 'reports')
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async createGroup(orgId: string, name: string, description?: string, color?: string) {
    cache.invalidate(`groups:${orgId}`)
    return this.request<{ ok: boolean; group: any }>(`/orgs/${orgId}/groups`, {
      method: 'POST',
      body: JSON.stringify({ name, description, color }),
    })
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async getGroup(orgId: string, groupId: string, ownerId?: string) {
    const query = ownerId ? `?ownerId=${encodeURIComponent(ownerId)}` : ''
    const cacheKey = ownerId ? `group:${orgId}:${groupId}:${ownerId}` : `group:${orgId}:${groupId}`
    return this.cachedRequest<{ ok: boolean; group: any }>(
      `/orgs/${orgId}/groups/${groupId}${query}`,
      cacheKey,
      'default'
    )
  }

  async updateGroup(
    orgId: string,
    groupId: string,
    updates: { name?: string; description?: string; color?: string }
  ) {
    cache.invalidate(`groups:${orgId}`)
    cache.invalidate(`group:${orgId}:${groupId}`)
    return this.request<{ ok: boolean }>(`/orgs/${orgId}/groups/${groupId}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    })
  }

  async deleteGroup(orgId: string, groupId: string) {
    cache.invalidate(`groups:${orgId}`)
    return this.request<{ ok: boolean }>(`/orgs/${orgId}/groups/${groupId}`, { method: 'DELETE' })
  }

  async addParentToGroup(
    orgId: string,
    groupId: string,
    parentUserId: string,
    childIds?: string[]
  ) {
    cache.invalidate(`group:${orgId}:${groupId}`)
    return this.request<{ ok: boolean }>(`/orgs/${orgId}/groups/${groupId}/parents`, {
      method: 'POST',
      body: JSON.stringify({ parentUserId, childIds }),
    })
  }

  async removeParentFromGroup(orgId: string, groupId: string, parentUserId: string) {
    cache.invalidate(`group:${orgId}:${groupId}`)
    return this.request<{ ok: boolean }>(
      `/orgs/${orgId}/groups/${groupId}/parents/${parentUserId}`,
      { method: 'DELETE' }
    )
  }

  async assignGroupTasks(
    orgId: string,
    groupId: string,
    contentTaskIds: string[],
    dueDate?: string | null,
    ownerId?: string,
    contentRoadmapIds?: string[]
  ) {
    const url = ownerId
      ? `/orgs/${orgId}/groups/${groupId}/assign?ownerId=${encodeURIComponent(ownerId)}`
      : `/orgs/${orgId}/groups/${groupId}/assign`
    cache.invalidate(`groupAssignments:${orgId}:${groupId}`)
    cache.invalidate(`groups:${orgId}`)
    return this.request<{
      ok: boolean
      tasksCreated: number
      childCount: number
      taskCount: number
    }>(url, {
      method: 'POST',
      body: JSON.stringify({
        contentTaskIds,
        contentRoadmapIds: contentRoadmapIds ?? [],
        dueDate: dueDate ?? null,
      }),
    })
  }

  async getGroupAssignment(orgId: string, groupId: string, assignmentId: string, ownerId?: string) {
    const query = ownerId ? `?ownerId=${encodeURIComponent(ownerId)}` : ''
    const cacheKey = `groupAssignment:${orgId}:${assignmentId}`
    return this.cachedRequest<{
      ok: boolean
      assignment: {
        id: string
        groupId: string
        groupName: string
        ownerId: string
        title: string
        description: string | null
        dueDate: string | null
        taskTitles: string[]
        contentTaskIds: string[]
        contentRoadmapIds: string[]
        roadmapNames: string[]
        roadmaps: { id: string; name: string; taskTitles: string[]; taskIds?: string[] }[]
        childCount: number
        status: 'active' | 'closed'
        assignedAt: string | null
        submissions: Array<{
          childId: string
          childName: string
          age?: number
          tasks: Array<{
            taskId: string
            title: string
            submissionText: string | null
            fileUrl: string | null
            submittedAt: string | null
          }>
          status: 'pending' | 'submitted' | 'graded'
          submittedAt: string | null
          grade: 'approved' | 'needs_revision' | null
          feedback: string | null
          feedbackAt: string | null
        }>
      }
    }>(
      `/orgs/${orgId}/groups/${groupId}/assignments/${assignmentId}${query}`,
      cacheKey,
      'assignment'
    )
  }

  async updateGroupAssignment(
    orgId: string,
    groupId: string,
    assignmentId: string,
    updates: {
      status?: 'active' | 'closed'
      dueDate?: string | null
      title?: string
      description?: string | null
    }
  ) {
    cache.invalidate(`groupAssignments:${orgId}:${groupId}`)
    cache.invalidate(`groupAssignment:${orgId}:${assignmentId}`)
    return this.request<{ ok: boolean }>(
      `/orgs/${orgId}/groups/${groupId}/assignments/${assignmentId}`,
      { method: 'PATCH', body: JSON.stringify(updates) }
    )
  }

  async deleteGroupAssignment(orgId: string, groupId: string, assignmentId: string) {
    cache.invalidate(`groupAssignments:${orgId}:${groupId}`)
    cache.invalidate(`groupAssignment:${orgId}:${assignmentId}`)
    cache.invalidate(`groups:${orgId}`)
    return this.request<{ ok: boolean }>(
      `/orgs/${orgId}/groups/${groupId}/assignments/${assignmentId}`,
      { method: 'DELETE' }
    )
  }

  async getAssignmentComments(orgId: string, groupId: string, assignmentId: string) {
    return this.request<{
      ok: boolean
      comments: Array<{
        id: string
        authorId: string
        authorName: string
        authorRole: string
        text: string
        createdAt: string | null
      }>
    }>(`/orgs/${orgId}/groups/${groupId}/assignments/${assignmentId}/comments`)
  }

  async addAssignmentComment(orgId: string, groupId: string, assignmentId: string, text: string) {
    return this.request<{
      ok: boolean
      comment: { id: string; authorName: string; text: string; createdAt: string }
    }>(`/orgs/${orgId}/groups/${groupId}/assignments/${assignmentId}/comments`, {
      method: 'POST',
      body: JSON.stringify({ text }),
    })
  }

  async reviewSubmission(
    orgId: string,
    groupId: string,
    assignmentId: string,
    childId: string,
    data: { grade: 'approved' | 'needs_revision'; feedback?: string }
  ) {
    cache.invalidate(`groupAssignment:${orgId}:${assignmentId}`)
    return this.request<{ ok: boolean; childId: string; grade: string }>(
      `/orgs/${orgId}/groups/${groupId}/assignments/${assignmentId}/submissions/${childId}`,
      { method: 'PATCH', body: JSON.stringify(data) }
    )
  }

  async getGroupAssignments(orgId: string, groupId: string, ownerId?: string) {
    const url = ownerId
      ? `/orgs/${orgId}/groups/${groupId}/assignments?ownerId=${encodeURIComponent(ownerId)}`
      : `/orgs/${orgId}/groups/${groupId}/assignments`
    return this.cachedRequest<{
      ok: boolean
      assignments: Array<{
        id: string
        groupId: string
        groupName: string
        title: string
        taskTitles: string[]
        contentTaskIds: string[]
        contentRoadmapIds: string[]
        roadmapNames: string[]
        childCount: number
        tasksCreated: number
        assignedBy: string
        assignedAt: string | null
      }>
      count: number
    }>(url, `groupAssignments:${orgId}:${groupId}`, 'default')
  }

  // Admin: Organizations
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async listOrganizations() {
    return this.cachedRequest<{ ok: boolean; organizations: any[]; count: number }>(
      '/admin/organizations',
      'admin:organizations',
      'organizations'
    )
  }

  async createOrganization(name: string, country?: string) {
    cache.invalidate('admin:organizations')
    return this.request<{ ok: boolean; orgId: string; name: string }>('/admin/organizations', {
      method: 'POST',
      body: JSON.stringify({ name, country }),
    })
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async getOrgSpecialists(orgId: string) {
    return this.cachedRequest<{ ok: boolean; specialists: any[]; count: number }>(
      `/admin/orgs/${orgId}/specialists`,
      `admin:specialists:${orgId}`,
      'default'
    )
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async getOrgParents(orgId: string) {
    return this.cachedRequest<{ ok: boolean; parents: any[]; count: number }>(
      `/admin/orgs/${orgId}/parents`,
      `admin:parents:${orgId}`,
      'default'
    )
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async getOrgChildren(orgId: string) {
    return this.cachedRequest<{ ok: boolean; children: any[]; count: number }>(
      `/admin/orgs/${orgId}/children`,
      `admin:children:${orgId}`,
      'default'
    )
  }

  // Admin: Invites
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async listInvites() {
    return this.cachedRequest<{ ok: boolean; invites: any[]; count: number }>(
      '/admin/invites',
      'admin:invites',
      'default'
    )
  }

  async generateInviteCode(data: {
    orgId: string
    role: string
    expiresAt?: string
    maxUses?: number
  }) {
    cache.invalidate('admin:invites')
    return this.request<{ ok: boolean; code: string; inviteLink: string }>('/admin/invites', {
      method: 'POST',
      body: JSON.stringify(data),
    })
  }

  // Admin: Content
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async getTasks() {
    return this.cachedRequest<{ ok: boolean; tasks: any[]; count: number }>(
      '/admin/content/tasks',
      'admin:tasks',
      'default'
    )
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async createTask(task: any) {
    cache.invalidate('admin:tasks')
    return this.request<{ ok: boolean; task: any }>('/admin/content/tasks', {
      method: 'POST',
      body: JSON.stringify(task),
    })
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async updateTask(taskId: string, updates: any) {
    cache.invalidate('admin:tasks')
    return this.request<{ ok: boolean; task: any }>(`/admin/content/tasks/${taskId}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    })
  }

  async deleteTask(taskId: string) {
    cache.invalidate('admin:tasks')
    return this.request<{ ok: boolean }>(`/admin/content/tasks/${taskId}`, { method: 'DELETE' })
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async getRoadmaps() {
    return this.cachedRequest<{ ok: boolean; roadmaps: any[]; count: number }>(
      '/admin/content/roadmaps',
      'admin:roadmaps',
      'default'
    )
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async createRoadmap(roadmap: any) {
    cache.invalidate('admin:roadmaps')
    return this.request<{ ok: boolean; roadmap: any }>('/admin/content/roadmaps', {
      method: 'POST',
      body: JSON.stringify(roadmap),
    })
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async updateRoadmap(roadmapId: string, updates: any) {
    cache.invalidate('admin:roadmaps')
    return this.request<{ ok: boolean; roadmap: any }>(`/admin/content/roadmaps/${roadmapId}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    })
  }

  async deleteRoadmap(roadmapId: string) {
    cache.invalidate('admin:roadmaps')
    return this.request<{ ok: boolean }>(`/admin/content/roadmaps/${roadmapId}`, {
      method: 'DELETE',
    })
  }

  // Org content (tasks & roadmaps for parents by org code)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async getOrgContentTasks(orgId: string) {
    return this.cachedRequest<{ ok: boolean; tasks: any[]; count: number }>(
      `/orgs/${orgId}/content/tasks`,
      `orgContent:tasks:${orgId}`,
      'default'
    )
  }

  async getOrgContentTask(orgId: string, taskId: string) {
    return this.cachedRequest<{ ok: boolean; task: any }>(
      `/orgs/${orgId}/content/tasks/${taskId}`,
      `orgContent:task:${orgId}:${taskId}`,
      'default'
    )
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async createOrgContentTask(orgId: string, task: any) {
    cache.invalidate(`orgContent:tasks:${orgId}`)
    return this.request<{ ok: boolean; task: any }>(`/orgs/${orgId}/content/tasks`, {
      method: 'POST',
      body: JSON.stringify(task),
    })
  }

  /** Upload media file and create org task in one request. */
  async uploadOrgTaskMedia(
    orgId: string,
    file: File,
    options: {
      title: string
      description?: string
      category?: string
      difficulty?: 'easy' | 'medium' | 'hard'
      estimatedDuration?: number
      ageRange?: { min: number; max: number }
      instructions?: string[]
    }
  ) {
    const formData = new FormData()
    formData.append('title', options.title)
    if (options.description) formData.append('description', options.description)
    if (options.category) formData.append('category', options.category)
    if (options.difficulty) formData.append('difficulty', options.difficulty)
    if (options.estimatedDuration != null)
      formData.append('estimatedDuration', options.estimatedDuration.toString())
    if (options.ageRange) {
      formData.append('ageRangeMin', options.ageRange.min.toString())
      formData.append('ageRangeMax', options.ageRange.max.toString())
    }
    if (options.instructions?.length)
      formData.append('instructions', JSON.stringify(options.instructions))
    formData.append('media', file)
    if (!this.token) await this.resolveToken(false)
    const headers = new Headers()
    if (this.token) headers.set('Authorization', `Bearer ${this.token}`)
    const response = await fetch(`${this.baseUrl}/orgs/${orgId}/content/tasks/upload`, {
      method: 'POST',
      body: formData,
      headers,
    })
    if (!response.ok) {
      const err = await response.json().catch(() => ({ error: `HTTP ${response.status}` }))
      throw new Error(err.error || err.message || 'Upload failed')
    }
    cache.invalidate(`orgContent:tasks:${orgId}`)
    return response.json()
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async updateOrgContentTask(orgId: string, taskId: string, updates: any) {
    cache.invalidate(`orgContent:tasks:${orgId}`)
    return this.request<{ ok: boolean; task: any }>(`/orgs/${orgId}/content/tasks/${taskId}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    })
  }

  async deleteOrgContentTask(orgId: string, taskId: string) {
    cache.invalidate(`orgContent:tasks:${orgId}`)
    return this.request<{ ok: boolean }>(`/orgs/${orgId}/content/tasks/${taskId}`, {
      method: 'DELETE',
    })
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async getOrgContentRoadmaps(orgId: string) {
    return this.cachedRequest<{ ok: boolean; roadmaps: any[]; count: number }>(
      `/orgs/${orgId}/content/roadmaps`,
      `orgContent:roadmaps:${orgId}`,
      'default'
    )
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async createOrgContentRoadmap(orgId: string, roadmap: any) {
    cache.invalidate(`orgContent:roadmaps:${orgId}`)
    return this.request<{ ok: boolean; roadmap: any }>(`/orgs/${orgId}/content/roadmaps`, {
      method: 'POST',
      body: JSON.stringify(roadmap),
    })
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async updateOrgContentRoadmap(orgId: string, roadmapId: string, updates: any) {
    cache.invalidate(`orgContent:roadmaps:${orgId}`)
    return this.request<{ ok: boolean; roadmap: any }>(
      `/orgs/${orgId}/content/roadmaps/${roadmapId}`,
      { method: 'PATCH', body: JSON.stringify(updates) }
    )
  }

  async deleteOrgContentRoadmap(orgId: string, roadmapId: string) {
    cache.invalidate(`orgContent:roadmaps:${orgId}`)
    return this.request<{ ok: boolean }>(`/orgs/${orgId}/content/roadmaps/${roadmapId}`, {
      method: 'DELETE',
    })
  }

  async uploadTaskMedia(
    file: File,
    title: string,
    options?: {
      description?: string
      category?: string
      difficulty?: 'easy' | 'medium' | 'hard'
      estimatedDuration?: number
      ageRange?: { min: number; max: number }
      instructions?: string[]
      taskId?: string
    }
  ) {
    const formData = new FormData()

    // Fields first, then file
    formData.append('title', title)
    if (options?.description) formData.append('description', options.description)
    if (options?.category) formData.append('category', options.category)
    if (options?.difficulty) formData.append('difficulty', options.difficulty)
    if (options?.estimatedDuration)
      formData.append('estimatedDuration', options.estimatedDuration.toString())
    if (options?.ageRange) {
      formData.append('ageRangeMin', options.ageRange.min.toString())
      formData.append('ageRangeMax', options.ageRange.max.toString())
    }
    if (options?.instructions?.length)
      formData.append('instructions', JSON.stringify(options.instructions))
    formData.append('media', file)

    if (!this.token) await this.resolveToken(false)
    const headers = new Headers()
    if (this.token) headers.set('Authorization', `Bearer ${this.token}`)

    const url = `${this.baseUrl}/admin/content/tasks/upload${options?.taskId ? `?taskId=${options.taskId}` : ''}`
    const response = await fetch(url, { method: 'POST', body: formData, headers })

    if (!response.ok) {
      const error = await response.json().catch(() => ({ error: `HTTP ${response.status}` }))
      throw new Error(error.error || error.details || 'Upload failed')
    }

    cache.invalidate('admin:tasks')
    return response.json()
  }

  // Branches
  async getBranches(orgId: string) {
    return this.cachedRequest<{ ok: boolean; branches: Branch[] }>(
      `/orgs/${orgId}/branches`,
      `branches:${orgId}`,
      'branches'
    )
  }

  async getBranchStats(orgId: string) {
    return this.request<{
      ok: boolean
      month: string
      stats: Array<{
        branchId: string
        name: string
        revenueThisMonth: number
        unpaidCount: number
        unpaidAmount: number
        teamCount: number
      }>
      totals: {
        revenueThisMonth: number
        unpaidCount: number
        unpaidAmount: number
        teamCount: number
      }
    }>(`/orgs/${orgId}/branches/stats`)
  }

  async createBranch(
    orgId: string,
    data: {
      name: string
      address?: string
      phone?: string
      contactPerson?: string
      description?: string
      photoUrl?: string
    }
  ) {
    cache.invalidate(`branches:${orgId}`)
    return this.request<{ ok: boolean; branch: Branch }>(`/orgs/${orgId}/branches`, {
      method: 'POST',
      body: JSON.stringify(data),
    })
  }

  async updateBranch(
    orgId: string,
    branchId: string,
    data: Partial<{
      name: string
      address: string
      phone: string
      contactPerson: string
      description: string
      photoUrl: string
    }>
  ) {
    cache.invalidate(`branches:${orgId}`)
    return this.request<{ ok: boolean }>(`/orgs/${orgId}/branches/${branchId}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    })
  }

  async deleteBranch(orgId: string, branchId: string) {
    cache.invalidate(`branches:${orgId}`)
    return this.request<{ ok: boolean }>(`/orgs/${orgId}/branches/${branchId}`, {
      method: 'DELETE',
    })
  }

  // Leads / Admissions CRM
  async getLeads(orgId: string, params?: { branchId?: string; status?: LeadStatus }) {
    const query = new URLSearchParams()
    if (params?.branchId) query.set('branchId', params.branchId)
    if (params?.status) query.set('status', params.status)
    const qs = query.toString()
    return this.request<{ ok: boolean; leads: Lead[]; count: number }>(
      `/orgs/${orgId}/leads${qs ? `?${qs}` : ''}`,
      { cache: 'no-store' }
    )
  }

  async createLead(
    orgId: string,
    data: {
      branchId?: string | null
      parentName: string
      phone: string
      email?: string
      childName?: string
      programInterest?: string
      notes?: string
    }
  ) {
    return this.request<{ ok: boolean; lead: Lead }>(`/orgs/${orgId}/leads`, {
      method: 'POST',
      body: JSON.stringify(data),
    })
  }

  async updateLead(
    orgId: string,
    leadId: string,
    data: Partial<{
      status: LeadStatus
      branchId: string | null
      assignedTo: string | null
      notes: string | null
    }>
  ) {
    return this.request<{ ok: boolean }>(`/orgs/${orgId}/leads/${leadId}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    })
  }

  async deleteLead(orgId: string, leadId: string) {
    return this.request<{ ok: boolean }>(`/orgs/${orgId}/leads/${leadId}`, {
      method: 'DELETE',
    })
  }

  async getLeadsAnalytics(orgId: string) {
    return this.request<{
      ok: boolean
      total: number
      totalByStatus: Record<string, number>
      conversionRate: number
      byBranch: LeadBranchStat[]
    }>(`/orgs/${orgId}/leads/analytics`, { cache: 'no-store' })
  }

  // Finance — Attendance
  async getAttendance(orgId: string, date: string) {
    return this.request<{ ok: boolean; date: string; records: AttendanceRecord[] }>(
      `/orgs/${orgId}/attendance?date=${date}`
    )
  }

  async saveAttendance(
    orgId: string,
    data: {
      childId: string
      childName: string
      date: string
      status: 'present' | 'absent' | 'late'
      note?: string
    }
  ) {
    return this.request<{ ok: boolean }>(`/orgs/${orgId}/attendance`, {
      method: 'POST',
      body: JSON.stringify(data),
    })
  }

  // Finance — Monthly Fees
  async getMonthlyFees(orgId: string, month: string, branchId?: string) {
    const qs = new URLSearchParams({ month })
    if (branchId) qs.set('branchId', branchId)
    return this.request<{ ok: boolean; month: string; records: FeeRecord[] }>(
      `/orgs/${orgId}/finance?${qs}`
    )
  }

  async saveFee(
    orgId: string,
    data: {
      childId: string
      childName: string
      month: string
      amount: number
      status: 'paid' | 'pending' | 'overdue'
      note?: string
    }
  ) {
    return this.request<{ ok: boolean }>(`/orgs/${orgId}/finance`, {
      method: 'POST',
      body: JSON.stringify(data),
    })
  }

  async improveInstruction(data: {
    roughText: string
    language: 'ru' | 'en' | 'ky'
    context?: {
      title?: string
      category?: string
      ageMin?: number
      ageMax?: number
    }
  }) {
    return this.request<{ ok: boolean; result: ImprovedInstructionResult }>(
      '/api/specialist/ai/improve-instruction',
      {
        method: 'POST',
        body: JSON.stringify(data),
      }
    )
  }

  // ── Notifications ─────────────────────────────────────────────────────────
  async getNotifications(options: { limit?: number; unreadOnly?: boolean } = {}) {
    const qs = new URLSearchParams()
    if (options.limit) qs.set('limit', String(options.limit))
    if (options.unreadOnly) qs.set('unreadOnly', 'true')
    return this.cachedRequest<{ notifications: NotificationItem[] }>(
      `/api/notifications?${qs}`,
      `notifications:${qs.toString()}`,
      'notifications'
    )
  }

  async getUnreadCount() {
    return this.cachedRequest<{ count: number }>(
      '/api/notifications/unread-count',
      'notifications:unread',
      'unreadCount'
    )
  }

  async markNotificationRead(id: string) {
    cache.invalidate('notifications:')
    return this.request<{ ok: boolean }>(`/api/notifications/${id}/read`, { method: 'PATCH' })
  }

  async markAllNotificationsRead() {
    cache.invalidate('notifications:')
    return this.request<{ ok: boolean; updated: number }>('/api/notifications/read-all', {
      method: 'PATCH',
    })
  }

  async getNotificationPreferences() {
    return this.request<{ preferences: NotificationPreferences }>('/api/notifications/preferences')
  }

  async updateNotificationPreferences(prefs: Partial<NotificationPreferences>) {
    return this.request<{ ok: boolean }>('/api/notifications/preferences', {
      method: 'PATCH',
      body: JSON.stringify(prefs),
    })
  }

  // Activity Feed
  async listActivityFeed(
    orgId: string,
    childId: string,
    filters?: { type?: string; visibility?: string }
  ): Promise<ActivityFeedItem[]> {
    const qs = new URLSearchParams()
    if (filters?.type) qs.set('type', filters.type)
    if (filters?.visibility) qs.set('visibility', filters.visibility)
    const query = qs.toString() ? `?${qs}` : ''
    const response = await this.request<ActivityFeedItem[] | ActivityFeedResponse>(
      `/orgs/${orgId}/children/${childId}/feed${query}`
    )

    return Array.isArray(response) ? response : response.items
  }

  async createActivityFeedItem(
    orgId: string,
    childId: string,
    data: { type: string; body: string; title?: string; visibility: 'internal' | 'parent_visible' }
  ): Promise<ActivityFeedItem> {
    return this.request<ActivityFeedItem>(`/orgs/${orgId}/children/${childId}/feed`, {
      method: 'POST',
      body: JSON.stringify(data),
    })
  }

  async updateActivityFeedItem(
    orgId: string,
    childId: string,
    feedItemId: string,
    data: Partial<ActivityFeedItem>
  ): Promise<ActivityFeedItem> {
    return this.request<ActivityFeedItem>(`/orgs/${orgId}/children/${childId}/feed/${feedItemId}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    })
  }

  async deleteActivityFeedItem(orgId: string, childId: string, feedItemId: string): Promise<void> {
    await this.request<void>(`/orgs/${orgId}/children/${childId}/feed/${feedItemId}`, {
      method: 'DELETE',
    })
  }

  async listFeedComments(
    orgId: string,
    childId: string,
    feedItemId: string
  ): Promise<ActivityComment[]> {
    return this.request<ActivityComment[]>(
      `/orgs/${orgId}/children/${childId}/feed/${feedItemId}/comments`
    )
  }

  async addFeedComment(
    orgId: string,
    childId: string,
    feedItemId: string,
    body: string,
    visibility: 'internal' | 'parent_visible'
  ): Promise<ActivityComment> {
    return this.request<ActivityComment>(
      `/orgs/${orgId}/children/${childId}/feed/${feedItemId}/comments`,
      { method: 'POST', body: JSON.stringify({ body, visibility }) }
    )
  }

  async markActivityFeedRead(
    orgId: string,
    childId: string,
    feedItemIds: string[]
  ): Promise<{ marked: number }> {
    return this.request<{ marked: number }>(`/orgs/${orgId}/children/${childId}/feed/read`, {
      method: 'PATCH',
      body: JSON.stringify({ feedItemIds }),
    })
  }

  /** Reply to a parent message inside a legacy conversation (so parent sees it in mobile app) */
  async sendConversationReply(conversationId: string, text: string): Promise<void> {
    await this.request<{ ok: boolean }>(`/api/conversations/${conversationId}/messages`, {
      method: 'POST',
      body: JSON.stringify({ text }),
    })
  }

  // ── Guardians ──────────────────────────────────────────────────────────────

  async getChildGuardians(orgId: string, childId: string): Promise<Guardian[]> {
    const res = await this.request<{ ok: boolean; guardians: Guardian[] }>(
      `/orgs/${orgId}/children/${childId}/guardians`
    )
    return res.guardians
  }

  async addChildGuardian(orgId: string, childId: string, data: GuardianInput): Promise<Guardian> {
    const res = await this.request<{ ok: boolean; guardian: Guardian }>(
      `/orgs/${orgId}/children/${childId}/guardians`,
      { method: 'POST', body: JSON.stringify(data) }
    )
    return res.guardian
  }

  async updateChildGuardian(
    orgId: string,
    childId: string,
    guardianId: string,
    data: Partial<GuardianInput>
  ): Promise<Guardian> {
    const res = await this.request<{ ok: boolean; guardian: Guardian }>(
      `/orgs/${orgId}/children/${childId}/guardians/${guardianId}`,
      { method: 'PATCH', body: JSON.stringify(data) }
    )
    return res.guardian
  }

  async deleteChildGuardian(orgId: string, childId: string, guardianId: string): Promise<void> {
    await this.request<void>(`/orgs/${orgId}/children/${childId}/guardians/${guardianId}`, {
      method: 'DELETE',
    })
  }

  // ── Intake form ────────────────────────────────────────────────────────────

  async getChildIntake(orgId: string, childId: string): Promise<ChildIntakeForm | null> {
    const res = await this.request<{ ok: boolean; intake: ChildIntakeForm | null }>(
      `/orgs/${orgId}/children/${childId}/intake`
    )
    return res.intake
  }

  async getChildIntakeHistory(orgId: string, childId: string): Promise<IntakeHistoryEntry[]> {
    const res = await this.request<{ ok: boolean; entries: IntakeHistoryEntry[] }>(
      `/orgs/${orgId}/children/${childId}/intake/history`
    )
    return res.entries
  }

  async saveChildIntake(
    orgId: string,
    childId: string,
    data: Partial<ChildIntakeForm>
  ): Promise<{ ok: boolean; updatedAt: string; isNew: boolean }> {
    return this.request(`/orgs/${orgId}/children/${childId}/intake`, {
      method: 'PUT',
      body: JSON.stringify(data),
    })
  }

  // ── AI Reports ────────────────────────────────────────────────────────────

  async generateAIReport(params: {
    orgId: string
    childId: string
    periodStart: string
    periodEnd: string
    specialistType:
      | 'speech_therapist'
      | 'psychologist'
      | 'aba_specialist'
      | 'defectologist'
      | 'ot_specialist'
    language: 'ru' | 'en' | 'ky'
    selectedMetrics: Record<string, string[]>
    additionalNotes?: string
    childName: string
    childAge?: number
  }) {
    const { orgId, childId, ...body } = params
    return this.request<{ ok: boolean; childId: string; text: string }>(
      `/orgs/${orgId}/children/${childId}/ai-reports/generate`,
      { method: 'POST', body: JSON.stringify(body) }
    )
  }

  async saveAIReport(params: {
    orgId: string
    childId: string
    periodStart: string
    periodEnd: string
    specialistType:
      | 'speech_therapist'
      | 'psychologist'
      | 'aba_specialist'
      | 'defectologist'
      | 'ot_specialist'
    language: 'ru' | 'en' | 'ky'
    selectedMetrics: Record<string, string[]>
    additionalNotes?: string
    aiGeneratedText: string
    finalText: string
    status: 'draft' | 'sent'
  }) {
    const { orgId, childId, ...body } = params
    cache.invalidate(`aiReports:${orgId}:${childId}`)
    return this.request<{ ok: boolean; reportId: string }>(
      `/orgs/${orgId}/children/${childId}/ai-reports`,
      { method: 'POST', body: JSON.stringify(body) }
    )
  }

  async listAIReports(orgId: string, childId: string) {
    return this.cachedRequest<{ ok: boolean; reports: any[] }>(
      `/orgs/${orgId}/children/${childId}/ai-reports`,
      `aiReports:${orgId}:${childId}`,
      'default'
    )
  }

  // ── Organization reviews ────────────────────────────────────────────────────

  async getOrgReviewsAdmin(orgId: string) {
    return this.request<{
      ok: boolean
      reviews: {
        id: string
        authorId: string
        authorName: string
        rating: number
        text: string
        status: 'published' | 'removed'
        createdAt: string
        updatedAt: string
        isVerifiedEnrollment: boolean
      }[]
      reviewCount: number
      averageRating: number
    }>(`/orgs/${orgId}/reviews`)
  }

  async updateReviewStatus(orgId: string, reviewId: string, status: 'published' | 'removed') {
    return this.request<{ ok: boolean }>(`/orgs/${orgId}/reviews/${reviewId}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status }),
    })
  }

  // ── Bookings ──────────────────────────────────────────────────────────────

  async getOrgBookings(orgId: string, status?: string, specialistId?: string, branchId?: string) {
    const params = new URLSearchParams()
    if (status) params.set('status', status)
    if (specialistId) params.set('specialistId', specialistId)
    if (branchId) params.set('branchId', branchId)
    const q = params.size > 0 ? `?${params}` : ''
    return this.request<{
      ok: boolean
      bookings: {
        id: string
        orgId: string
        specialistId: string
        branchId?: string | null
        parentId: string
        childId: string | null
        serviceId: string | null
        slotId: string
        date: string
        startTime: string
        endTime: string
        status: 'pending' | 'confirmed' | 'completed' | 'cancelled'
        intakeStatus: 'none' | 'pending' | 'submitted' | 'reviewed'
        intakeFormId: string | null
        notes: string | null
        cancelReason: string | null
        paymentStatus?: 'pending' | 'paid' | 'released' | null
        paymentDueAt?: string | null
        createdAt: string
        updatedAt: string
      }[]
    }>(`/orgs/${orgId}/bookings${q}`)
  }

  async updateBookingStatus(
    orgId: string,
    bookingId: string,
    status: 'confirmed' | 'completed' | 'cancelled',
    cancelReason?: string
  ) {
    return this.request<{ ok: boolean }>(`/orgs/${orgId}/bookings/${bookingId}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status, cancelReason }),
    })
  }

  // ── Intake submissions ────────────────────────────────────────────────────

  async getBookingIntake(orgId: string, bookingId: string) {
    return this.request<{
      intake: {
        answers: Record<string, string | boolean>
        submittedAt: string
        templateSnapshot: {
          name: string
          fields: unknown[]
          sections?: unknown[]
        }
      } | null
    }>(`/orgs/${orgId}/bookings/${bookingId}/intake`)
  }

  async markIntakeReviewed(orgId: string, bookingId: string) {
    return this.request<{ ok: boolean }>(`/orgs/${orgId}/bookings/${bookingId}/intake/reviewed`, {
      method: 'POST',
    })
  }

  // ── Services ──────────────────────────────────────────────────────────────

  async getOrgServices(orgId: string) {
    return this.request<{
      services: {
        id: string
        name: string
        description: string | null
        durationMinutes: number
        price: number
        currency: string
        specialistId: string
        intakeFormId: string | null
      }[]
    }>(`/orgs/${orgId}/services`)
  }

  async createOrgService(
    orgId: string,
    payload: {
      name: string
      description?: string | null
      durationMinutes: number
      price: number
      currency: string
      specialistId?: string | null
      intakeFormId?: string | null
    }
  ) {
    return this.request<{ ok: boolean; service: { id: string } }>(`/orgs/${orgId}/services`, {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  }

  async updateOrgService(
    orgId: string,
    serviceId: string,
    payload: {
      name?: string
      description?: string | null
      durationMinutes?: number
      price?: number
      currency?: string
      specialistId?: string | null
      intakeFormId?: string | null
    }
  ) {
    return this.request<{ ok: boolean }>(`/orgs/${orgId}/services/${serviceId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    })
  }

  async deleteOrgService(orgId: string, serviceId: string) {
    return this.request<{ ok: boolean }>(`/orgs/${orgId}/services/${serviceId}`, {
      method: 'DELETE',
    })
  }

  async ensureDefaultIntakeTemplate(orgId: string) {
    return this.request<{ form: { id: string } }>(`/orgs/${orgId}/default-intake-template`, {
      method: 'POST',
    })
  }

  // ── Specialist availability ────────────────────────────────────────────────

  async getSpecialistAvailability(orgId: string, specialistId: string) {
    return this.request<{
      availability: {
        schedule: Record<string, { start: string; end: string }[]>
        slotDurationMinutes: number
        breakBetweenSlotsMinutes: number
      } | null
    }>(`/orgs/${orgId}/specialists/${specialistId}/availability`)
  }

  async updateSpecialistAvailability(
    orgId: string,
    specialistId: string,
    payload: {
      schedule: Record<string, { start: string; end: string }[]>
      slotDurationMinutes: number
      breakBetweenSlotsMinutes: number
    }
  ) {
    return this.request<{ ok: boolean }>(
      `/orgs/${orgId}/specialists/${specialistId}/availability`,
      { method: 'PUT', body: JSON.stringify(payload) }
    )
  }

  // ── Cohorts ───────────────────────────────────────────────────────────────

  async getCohorts(orgId: string, params?: { branchId?: string }) {
    const qs = params?.branchId ? `?branchId=${encodeURIComponent(params.branchId)}` : ''
    return this.request<{ ok: boolean; cohorts: any[] }>(`/orgs/${orgId}/cohorts${qs}`)
  }

  async getCohort(orgId: string, cohortId: string) {
    return this.request<{ ok: boolean; cohort: any }>(`/orgs/${orgId}/cohorts/${cohortId}`)
  }

  async createCohort(orgId: string, body: Record<string, unknown>) {
    return this.request<{ ok: boolean; cohort: any }>(`/orgs/${orgId}/cohorts`, {
      method: 'POST',
      body: JSON.stringify(body),
    })
  }

  async updateCohort(orgId: string, cohortId: string, body: Record<string, unknown>) {
    return this.request<{ ok: boolean; cohort: any }>(`/orgs/${orgId}/cohorts/${cohortId}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    })
  }

  async uploadCohortCover(orgId: string, cohortId: string, file: File): Promise<string> {
    const formData = new FormData()
    formData.append('cover', file)

    if (!this.token) await this.resolveToken(false)
    const headers = new Headers()
    if (this.token) headers.set('Authorization', `Bearer ${this.token}`)

    const response = await fetch(`${this.baseUrl}/orgs/${orgId}/cohorts/${cohortId}/cover`, {
      method: 'POST',
      body: formData,
      headers,
    })
    if (!response.ok) {
      const err = await response.json().catch(() => ({ error: `HTTP ${response.status}` }))
      throw new Error(err.error || 'Upload failed')
    }
    const data = (await response.json()) as { ok: boolean; coverUrl: string }
    return data.coverUrl
  }

  async deleteCohort(orgId: string, cohortId: string) {
    return this.request<{ ok: boolean }>(`/orgs/${orgId}/cohorts/${cohortId}`, {
      method: 'DELETE',
    })
  }

  async hardDeleteCohort(orgId: string, cohortId: string) {
    return this.request<{ ok: boolean }>(`/orgs/${orgId}/cohorts/${cohortId}?force=true`, {
      method: 'DELETE',
    })
  }

  async getCohortSessions(orgId: string, cohortId: string) {
    return this.request<{ ok: boolean; sessions: any[] }>(
      `/orgs/${orgId}/cohorts/${cohortId}/sessions`
    )
  }

  async createCohortSession(orgId: string, cohortId: string, body: Record<string, unknown>) {
    return this.request<{ ok: boolean; session: any }>(
      `/orgs/${orgId}/cohorts/${cohortId}/sessions`,
      { method: 'POST', body: JSON.stringify(body) }
    )
  }

  async updateCohortSession(
    orgId: string,
    cohortId: string,
    sessionId: string,
    body: Record<string, unknown>
  ) {
    return this.request<{ ok: boolean; session: any }>(
      `/orgs/${orgId}/cohorts/${cohortId}/sessions/${sessionId}`,
      { method: 'PATCH', body: JSON.stringify(body) }
    )
  }

  async deleteCohortSession(orgId: string, cohortId: string, sessionId: string) {
    return this.request<{ ok: boolean }>(
      `/orgs/${orgId}/cohorts/${cohortId}/sessions/${sessionId}`,
      { method: 'DELETE' }
    )
  }

  async getCohortParticipants(orgId: string, cohortId: string) {
    return this.request<{ ok: boolean; participants: any[] }>(
      `/orgs/${orgId}/cohorts/${cohortId}/participants`
    )
  }

  async addCohortParticipant(orgId: string, cohortId: string, body: Record<string, unknown>) {
    return this.request<{ ok: boolean; participant: any }>(
      `/orgs/${orgId}/cohorts/${cohortId}/participants`,
      { method: 'POST', body: JSON.stringify(body) }
    )
  }

  async updateCohortParticipant(
    orgId: string,
    cohortId: string,
    participantId: string,
    body: Record<string, unknown>
  ) {
    return this.request<{ ok: boolean; participant: any }>(
      `/orgs/${orgId}/cohorts/${cohortId}/participants/${participantId}`,
      { method: 'PATCH', body: JSON.stringify(body) }
    )
  }

  async getCohortAttendance(orgId: string, cohortId: string, sessionId: string) {
    return this.request<{ ok: boolean; attendance: any[] }>(
      `/orgs/${orgId}/cohorts/${cohortId}/sessions/${sessionId}/attendance`
    )
  }

  async saveCohortAttendance(
    orgId: string,
    cohortId: string,
    sessionId: string,
    records: Array<{ childId: string; status: 'present' | 'absent' | 'late' }>
  ) {
    return this.request<{ ok: boolean; count: number }>(
      `/orgs/${orgId}/cohorts/${cohortId}/sessions/${sessionId}/attendance`,
      { method: 'POST', body: JSON.stringify({ records }) }
    )
  }

  // ── Schedule blocking ──────────────────────────────────────────────────────

  async getSpecialistBlocking(orgId: string, specialistId: string) {
    return this.request<{
      blocks: Array<{
        id: string
        startDate: string
        endDate: string
        startTime: string | null
        endTime: string | null
        reason: string | null
        createdAt: string
      }>
    }>(`/orgs/${orgId}/specialists/${specialistId}/blocking`)
  }

  async createSpecialistBlock(
    orgId: string,
    specialistId: string,
    payload: {
      startDate: string
      endDate: string
      startTime?: string | null
      endTime?: string | null
      reason?: string | null
    }
  ) {
    return this.request<{ ok: boolean; block: { id: string } }>(
      `/orgs/${orgId}/specialists/${specialistId}/blocking`,
      { method: 'POST', body: JSON.stringify(payload) }
    )
  }

  async deleteSpecialistBlock(orgId: string, specialistId: string, blockId: string) {
    return this.request<{ ok: boolean }>(
      `/orgs/${orgId}/specialists/${specialistId}/blocking/${blockId}`,
      { method: 'DELETE' }
    )
  }

  // ── Google Calendar integration ──────────────────────────────────────────

  async getCalendarConnectUrl() {
    return this.request<{ ok: boolean; url: string }>('/calendar/connect')
  }

  async getCalendarStatus() {
    return this.request<{
      ok: boolean
      connected: boolean
      googleEmail?: string
      connectedAt?: string
    }>('/calendar/status')
  }

  async disconnectCalendar() {
    return this.request<{ ok: boolean }>('/calendar/disconnect', { method: 'DELETE' })
  }

  // ── Legal / Consent ──────────────────────────────────────────────────────

  /** Public — no auth required */
  async getLegalDocuments() {
    return this.request<{
      documents: Array<{
        type: string
        version: string
        effectiveAt: string
        titleRu: string
        requiresReacceptance: boolean
        path: string
      }>
    }>('/legal/documents')
  }

  async getUserConsents() {
    return this.request<{
      consents: Array<{
        consentType: string
        isAccepted: boolean
        needsReacceptance: boolean
        documentVersion: string | null
        currentVersion: string
        acceptedAt: string | null
        withdrawnAt: string | null
      }>
    }>('/legal/consents')
  }

  async acceptConsent(
    consentType: string,
    documentVersion: string,
    locale = 'ru',
    metadata?: Record<string, string>
  ) {
    return this.request<{ ok: boolean; id: string; acceptedAt: string }>('/legal/consents', {
      method: 'POST',
      body: JSON.stringify({ consentType, documentVersion, locale, metadata }),
    })
  }

  async withdrawConsent(consentType: string) {
    return this.request<{ ok: boolean; withdrawnAt: string }>('/legal/consents/withdraw', {
      method: 'POST',
      body: JSON.stringify({ consentType }),
    })
  }

  async checkRequiredConsents() {
    return this.request<{ allRequiredAccepted: boolean; missing: string[] }>(
      '/legal/consents/check'
    )
  }

  // ─── Pre-recorded Courses ───────────────────────────────────────────────────

  async getOrgCourses(orgId: string) {
    return this.request<{ courses: import('../b2b/types/course').Course[] }>(
      `/orgs/${orgId}/courses`
    )
  }

  async createOrgCourse(orgId: string, data: Record<string, unknown>) {
    return this.request<{ id: string }>(`/orgs/${orgId}/courses`, {
      method: 'POST',
      body: JSON.stringify(data),
    })
  }

  async getOrgCourse(orgId: string, courseId: string) {
    return this.request<import('../b2b/types/course').Course>(`/orgs/${orgId}/courses/${courseId}`)
  }

  async updateOrgCourse(orgId: string, courseId: string, data: Record<string, unknown>) {
    return this.request<{ ok: boolean }>(`/orgs/${orgId}/courses/${courseId}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    })
  }

  async deleteOrgCourse(orgId: string, courseId: string) {
    return this.request<{ ok: boolean }>(`/orgs/${orgId}/courses/${courseId}`, {
      method: 'DELETE',
    })
  }

  async publishOrgCourse(orgId: string, courseId: string, publish: boolean) {
    return this.request<{ ok: boolean }>(`/orgs/${orgId}/courses/${courseId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: publish ? 'PUBLISHED' : 'DRAFT' }),
    })
  }

  async getCourseFull(orgId: string, courseId: string) {
    const [courseRes, modulesRes] = await Promise.all([
      this.request<{ course: Record<string, unknown> }>(`/orgs/${orgId}/courses/${courseId}`),
      this.request<{ modules: { id: string; [k: string]: unknown }[] }>(
        `/orgs/${orgId}/courses/${courseId}/modules`
      ),
    ])
    const modules = await Promise.all(
      (modulesRes.modules ?? []).map(async (mod) => {
        const lessonsRes = await this.request<{ lessons: unknown[] }>(
          `/orgs/${orgId}/courses/${courseId}/modules/${mod.id}/lessons`
        ).catch(() => ({ lessons: [] }))
        return { ...mod, lessons: lessonsRes.lessons ?? [] }
      })
    )
    return { ...(courseRes.course ?? courseRes), modules } as Record<string, unknown> & {
      modules: { id: string; lessons: unknown[] }[]
    }
  }

  async uploadCourseMedia(
    orgId: string,
    file: File,
    kind: 'cover' | 'lesson-video' | 'lesson-image' | 'lesson-pdf'
  ): Promise<{ url: string; path: string; filename?: string }> {
    const formData = new FormData()
    formData.append('media', file)
    formData.append('kind', kind)

    if (!this.token) await this.resolveToken(false)
    const headers = new Headers()
    if (this.token) headers.set('Authorization', `Bearer ${this.token}`)

    const response = await fetch(`${this.baseUrl}/orgs/${orgId}/courses/media`, {
      method: 'POST',
      body: formData,
      headers,
    })
    if (!response.ok) {
      const err = await response.json().catch(() => ({ error: `HTTP ${response.status}` }))
      throw new Error(err.error || 'Upload failed')
    }
    return response.json()
  }

  async createCourseModule(
    orgId: string,
    courseId: string,
    data: { title: string; description?: string; order: number }
  ) {
    return this.request<{ id: string }>(`/orgs/${orgId}/courses/${courseId}/modules`, {
      method: 'POST',
      body: JSON.stringify(data),
    })
  }

  async updateCourseModule(
    orgId: string,
    courseId: string,
    moduleId: string,
    data: Record<string, unknown>
  ) {
    return this.request<{ ok: boolean }>(`/orgs/${orgId}/courses/${courseId}/modules/${moduleId}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    })
  }

  async deleteCourseModule(orgId: string, courseId: string, moduleId: string) {
    return this.request<{ ok: boolean }>(`/orgs/${orgId}/courses/${courseId}/modules/${moduleId}`, {
      method: 'DELETE',
    })
  }

  async reorderCourseModules(orgId: string, courseId: string, order: string[]) {
    return this.request<{ ok: boolean }>(`/orgs/${orgId}/courses/${courseId}/modules/reorder`, {
      method: 'PATCH',
      body: JSON.stringify({ order }),
    })
  }

  async createCourseLesson(
    orgId: string,
    courseId: string,
    moduleId: string,
    data: Record<string, unknown>
  ) {
    return this.request<{ id: string }>(
      `/orgs/${orgId}/courses/${courseId}/modules/${moduleId}/lessons`,
      {
        method: 'POST',
        body: JSON.stringify(data),
      }
    )
  }

  async updateCourseLesson(
    orgId: string,
    courseId: string,
    moduleId: string,
    lessonId: string,
    data: Record<string, unknown>
  ) {
    return this.request<{ ok: boolean }>(
      `/orgs/${orgId}/courses/${courseId}/modules/${moduleId}/lessons/${lessonId}`,
      {
        method: 'PATCH',
        body: JSON.stringify(data),
      }
    )
  }

  async deleteCourseLesson(orgId: string, courseId: string, moduleId: string, lessonId: string) {
    return this.request<{ ok: boolean }>(
      `/orgs/${orgId}/courses/${courseId}/modules/${moduleId}/lessons/${lessonId}`,
      {
        method: 'DELETE',
      }
    )
  }

  async reorderCourseLessons(orgId: string, courseId: string, moduleId: string, order: string[]) {
    return this.request<{ ok: boolean }>(
      `/orgs/${orgId}/courses/${courseId}/modules/${moduleId}/lessons/reorder`,
      {
        method: 'PATCH',
        body: JSON.stringify({ order }),
      }
    )
  }

  // Clear all cache (useful for logout)
  clearCache() {
    cache.invalidate()
  }
}

export const apiClient = new ApiClient()
