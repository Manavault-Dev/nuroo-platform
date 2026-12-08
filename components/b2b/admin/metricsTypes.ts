/** Mirrors backend/src/domains/platformMetrics (metrics.ts, segments.ts, revenue.ts, revenueStore.ts). */

export interface DayRange {
  from: string
  to: string
}

export type Provider = 'password' | 'google' | 'apple' | 'phone' | 'other'

export interface DayPoint {
  day: string
  parents: number
  staff: number
  activeParents: number
  activeStaff: number
}

export interface WeekPoint {
  week: string
  signups: number
  signupGrowthPct: number | null
  newOrgs: number
  activeParents: number
  activeStaff: number
}

export interface Cohort {
  week: string
  size: number
  weeks: (number | null)[]
}

export type TestReason = 'admin' | 'blocked' | 'domain' | 'demo' | 'marked' | 'name' | 'team_only'

export interface TestConfig {
  orgIds: string[]
  emails: string[]
}

export interface Segments {
  orgs: {
    imported: number
    awaitingClaim: number
    confirmed: number
    onboarding: number
    activated: number
    paid: number
    test: number
  }
  parents: {
    total: number
    withoutChild: number
    withChild: number
    connected: number
    test: number
  }
  testAccounts: { uid: string; email: string; reason: TestReason }[]
  testOrgs: { id: string; name: string; reason: TestReason }[]
}

export interface MetricsReport {
  generatedAt: string
  today: string
  range: DayRange
  previous: DayRange
  totals: {
    users: number
    parents: number
    staff: number
    orgs: number
    paidOrgs: number
    /** Real (not demo) children in customer organizations. */
    childrenInOrgs: number
  }
  segments: Segments
  testConfig: TestConfig
  signups: {
    total: number
    parents: number
    staff: number
    previousTotal: number
    growthPct: number | null
    byProvider: Record<Provider, number>
  }
  newOrgs: { count: number; previous: number; growthPct: number | null }
  /** A useful action today, in 7 and in 30 days. */
  activeNow: { dau: number; wau: number; mau: number; stickinessPct: number | null }
  /** Opened the app, for any reason. */
  openedNow: { dau: number; wau: number; mau: number }
  activeParents: { count: number; previous: number; growthPct: number | null; avgDaily: number }
  activeStaff: { count: number; previous: number; growthPct: number | null }
  byDay: DayPoint[]
  weekly: WeekPoint[]
  retention: Cohort[]
}

export const CURRENCIES = ['KGS', 'USD', 'KZT', 'UZS', 'RUB', 'EUR'] as const
export type Currency = (typeof CURRENCIES)[number]
export type RevenueMethod = 'bank_transfer' | 'cash' | 'card' | 'stripe' | 'finik' | 'other'
/** What the admin can pick by hand; Finik payments arrive on their own. */
export const MANUAL_METHODS: RevenueMethod[] = ['bank_transfer', 'cash', 'card', 'stripe', 'other']

export const METHOD_LABEL: Record<RevenueMethod, string> = {
  bank_transfer: 'Перевод на счёт',
  cash: 'Наличные',
  card: 'Карта',
  stripe: 'Stripe',
  finik: 'Finik',
  other: 'Другое',
}

export interface RevenueEntry {
  id: string
  source: 'manual' | 'finik'
  orgId: string | null
  orgName: string
  amount: number
  currency: Currency
  receivedOn: string
  periodStart: string
  months: number
  method: RevenueMethod
  note: string
  createdAt: string | null
}

export interface CurrencyTotals {
  currency: Currency
  received: number
  previousReceived: number
  growthPct: number | null
  allTime: number
  mrr: number
  arr: number
  payingOrgs: number
  arpa: number | null
}

export interface MonthRevenue {
  month: string
  currency: Currency
  received: number
  recognized: number
}

export interface RevenueReport {
  range: DayRange
  previous: DayRange
  currentMonth: string
  totals: CurrencyTotals[]
  byMonth: MonthRevenue[]
  byMethod: { method: RevenueMethod; currency: Currency; amount: number; count: number }[]
  entries: RevenueEntry[]
}

export interface OrgOption {
  id: string
  name: string
}

export interface RevenueResponse {
  report: RevenueReport
  orgs: OrgOption[]
}

/** What the form sends to POST/PUT /admin/revenue. */
export interface RevenueInput {
  orgId: string | null
  orgName: string
  amount: number
  currency: Currency
  receivedOn: string
  periodStart: string
  months: number
  method: RevenueMethod
  note: string
}
