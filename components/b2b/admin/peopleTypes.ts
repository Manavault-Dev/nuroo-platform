/** Mirrors backend/src/domains/platformMetrics/people.ts. */
import type { Provider, TestReason } from '@/components/b2b/admin/metricsTypes'

export type Platform = 'ios' | 'android' | 'web' | 'other'
export type PersonRole = 'admin' | 'staff' | 'parent'
export type OrgStage = 'imported' | 'awaiting_claim' | 'confirmed' | 'onboarding' | 'activated'

export interface PersonRow {
  uid: string
  email: string
  provider: Provider
  role: PersonRole
  createdAt: string | null
  lastActiveAt: string | null
  orgs: { id: string; name: string }[]
  country: string | null
  countries: string[]
  platform: Platform | null
  platforms: Platform[]
  hasChild: boolean
  active30: boolean
  useful30: boolean
  blocked: boolean
  test: TestReason | null
}

export interface OrgRow {
  id: string
  name: string
  country: string | null
  city: string | null
  stage: OrgStage
  paid: boolean
  planId: string | null
  billingStatus: string | null
  createdAt: string | null
  ownerEmail: string | null
  members: number
  parents: number
  children: number
  invitesSent: number
  lastActiveAt: string | null
  test: TestReason | null
}

export interface CountryCount {
  country: string
  accounts: number
  parents: number
  staff: number
  active30: number
}

export interface PeopleSummary {
  generatedAt: string
  accounts: { total: number; parents: number; staff: number; active30: number; test: number }
  byCountry: CountryCount[]
  byPlatform: { platform: Platform | 'unknown'; accounts: number }[]
  byProvider: { provider: Provider; accounts: number }[]
  orgs: { total: number; paid: number; test: number }
  byStage: { stage: OrgStage; orgs: number }[]
  orgsByCountry: { country: string; orgs: number; activated: number; paid: number }[]
  countryUnknown: number
}

export interface PeopleReport {
  summary: PeopleSummary
  people: PersonRow[]
  orgs: OrgRow[]
}
