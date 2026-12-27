/**
 * Who uses Nuroo, one row each: every account and every organization, with where they come
 * from, what they do and how far along they are. The founder reads it as a table (search,
 * filters, Excel) and as short summaries by country, device and stage.
 *
 * Pure (no database), so every rule is unit-tested; `peopleLoader.ts` reads the data.
 * Test accounts and organizations are in the tables, marked, so the founder can see them and
 * switch them off; the summaries leave them out, like every other number (segments.ts).
 *
 * Honest about what is not known: a country is only known for accounts that opened Nuroo after
 * this was introduced. The summaries count the rest as "unknown" and never guess.
 */
import { addDays, dayOf } from './days.js'
import type { Platform } from './clientInfo.js'
import type { MetricsInputs, Provider } from './metrics.js'
import { findTests, type TestReason } from './segments.js'

export type PersonRole = 'admin' | 'staff' | 'parent'
export type OrgStage = 'imported' | 'awaiting_claim' | 'confirmed' | 'onboarding' | 'activated'

/** What the server last saw of an account (`userClients`). */
export interface ClientSeen {
  country: string | null
  platform: Platform | null
  countries: string[]
  platforms: Platform[]
}

/** What an organization wrote about itself, and what it pays. */
export interface OrgProfile {
  country: string | null
  city: string | null
  planId: string | null
  billingStatus: string | null
  createdByUid: string | null
}

export interface PeopleExtras {
  clients: Map<string, ClientSeen>
  orgProfiles: Map<string, OrgProfile>
}

export interface PersonRow {
  uid: string
  email: string
  provider: Provider
  role: PersonRole
  createdAt: string | null
  lastActiveAt: string | null
  orgs: { id: string; name: string }[]
  /** ISO country code the account last opened Nuroo from; null: not seen yet */
  country: string | null
  /** every country seen, so a family travelling is visible */
  countries: string[]
  platform: Platform | null
  platforms: Platform[]
  hasChild: boolean
  /** opened or did something useful in the last 30 days */
  active30: boolean
  /** did something useful in the last 30 days */
  useful30: boolean
  blocked: boolean
  test: TestReason | null
}

export interface OrgRow {
  id: string
  name: string
  /** what the organization wrote itself, free text */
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
  /** the latest sign of life among its members and parents */
  lastActiveAt: string | null
  test: TestReason | null
}

export interface CountryCount {
  /** ISO code, or 'unknown' */
  country: string
  accounts: number
  parents: number
  staff: number
  active30: number
}

export interface PeopleSummary {
  generatedAt: string
  accounts: { total: number; parents: number; staff: number; active30: number; test: number }
  /** by where the account last opened Nuroo from */
  byCountry: CountryCount[]
  byPlatform: { platform: Platform | 'unknown'; accounts: number }[]
  byProvider: { provider: Provider; accounts: number }[]
  orgs: { total: number; paid: number; test: number }
  byStage: { stage: OrgStage; orgs: number }[]
  /** by what the organization wrote itself */
  orgsByCountry: { country: string; orgs: number; activated: number; paid: number }[]
  /** accounts opened before the country was recorded: they join the known ones as they return */
  countryUnknown: number
}

export interface PeopleReport {
  summary: PeopleSummary
  people: PersonRow[]
  orgs: OrgRow[]
}

const iso = (d: Date | null): string | null => (d ? d.toISOString() : null)
const MONTH_DAYS = 30
const STAGES: OrgStage[] = ['imported', 'awaiting_claim', 'confirmed', 'onboarding', 'activated']

function stageOf(o: MetricsInputs['orgs'][number], realParents: number): OrgStage {
  if (o.status === 'unclaimed') return 'imported'
  if (o.status === 'pending_verification') return 'awaiting_claim'
  if (!o.hasOwner) return 'imported'
  const onboarding = o.realChildren > 0 || o.invitesSent > 0 || o.memberUids.length > 1
  if (!onboarding) return 'confirmed'
  return realParents > 0 ? 'activated' : 'onboarding'
}

/** Organizations write their country as text ("Кыргызстан", "kyrgyzstan "): the same one is counted once. */
const countryKey = (text: string | null): string => (text ?? '').trim().toLowerCase()

export function computePeople(
  inputs: MetricsInputs,
  extras: PeopleExtras,
  now: Date
): PeopleReport {
  const today = dayOf(now)
  const monthAgo = addDays(today, -(MONTH_DAYS - 1))
  const tests = findTests(inputs.users, inputs.orgs, inputs.testConfig)
  const testReasonOfUid = new Map(tests.accounts.map((a) => [a.uid, a.reason]))
  const testReasonOfOrg = new Map(tests.testOrgs.map((o) => [o.id, o.reason]))

  const opened = new Set<string>()
  const useful = new Set<string>()
  for (const a of inputs.activity) {
    if (a.day < monthAgo || a.day > today) continue
    opened.add(a.uid)
    if (a.useful) useful.add(a.uid)
  }

  const userByUid = new Map(inputs.users.map((u) => [u.uid, u]))
  const orgsOfUser = new Map<string, { id: string; name: string }[]>()
  for (const o of inputs.orgs) {
    for (const uid of [...o.memberUids, ...o.parentUids]) {
      const list = orgsOfUser.get(uid) ?? []
      if (!list.some((x) => x.id === o.id)) list.push({ id: o.id, name: o.name })
      orgsOfUser.set(uid, list)
    }
  }

  const people: PersonRow[] = inputs.users
    .map((u): PersonRow => {
      const seen = extras.clients.get(u.uid)
      const lastActive = u.lastActiveAt
      return {
        uid: u.uid,
        email: u.email,
        provider: u.provider,
        role: u.admin ? 'admin' : u.staff ? 'staff' : 'parent',
        createdAt: iso(u.createdAt),
        lastActiveAt: iso(lastActive),
        orgs: orgsOfUser.get(u.uid) ?? [],
        country: seen?.country ?? null,
        countries: seen?.countries ?? [],
        platform: seen?.platform ?? null,
        platforms: seen?.platforms ?? [],
        hasChild: u.hasChild,
        active30:
          opened.has(u.uid) ||
          (!!lastActive && lastActive.getTime() >= now.getTime() - 30 * 86_400_000),
        useful30: useful.has(u.uid),
        blocked: u.blocked,
        test: testReasonOfUid.get(u.uid) ?? null,
      }
    })
    .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))

  const orgs: OrgRow[] = inputs.orgs
    .map((o): OrgRow => {
      const profile = extras.orgProfiles.get(o.id)
      const realParents = o.parentUids.filter((uid) => !tests.uids.has(uid)).length
      const lastActive = [...o.memberUids, ...o.parentUids]
        .map((uid) => userByUid.get(uid)?.lastActiveAt?.getTime() ?? 0)
        .reduce((m, t) => Math.max(m, t), 0)
      const owner = profile?.createdByUid ? userByUid.get(profile.createdByUid) : undefined
      return {
        id: o.id,
        name: o.name,
        country: profile?.country?.trim() || null,
        city: profile?.city?.trim() || null,
        stage: stageOf(o, realParents),
        paid: o.paid,
        planId: profile?.planId ?? null,
        billingStatus: profile?.billingStatus ?? null,
        createdAt: iso(o.createdAt),
        ownerEmail: owner?.email || null,
        members: o.memberUids.length,
        parents: o.parentUids.length,
        children: o.realChildren,
        invitesSent: o.invitesSent,
        lastActiveAt: lastActive ? new Date(lastActive).toISOString() : null,
        test: testReasonOfOrg.get(o.id) ?? null,
      }
    })
    .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))

  return { summary: summarize(people, orgs, now), people, orgs }
}

function summarize(people: PersonRow[], orgs: OrgRow[], now: Date): PeopleSummary {
  const real = people.filter((p) => !p.test)
  const realOrgs = orgs.filter((o) => !o.test)

  const countries = new Map<string, CountryCount>()
  for (const p of real) {
    const key = p.country ?? 'unknown'
    const row = countries.get(key) ?? {
      country: key,
      accounts: 0,
      parents: 0,
      staff: 0,
      active30: 0,
    }
    row.accounts++
    if (p.role === 'parent') row.parents++
    else row.staff++
    if (p.active30) row.active30++
    countries.set(key, row)
  }
  const byCountry = [...countries.values()].sort(
    (a, b) =>
      Number(a.country === 'unknown') - Number(b.country === 'unknown') ||
      b.accounts - a.accounts ||
      a.country.localeCompare(b.country)
  )

  const platforms = new Map<Platform | 'unknown', number>()
  const providers = new Map<Provider, number>()
  for (const p of real) {
    platforms.set(p.platform ?? 'unknown', (platforms.get(p.platform ?? 'unknown') ?? 0) + 1)
    providers.set(p.provider, (providers.get(p.provider) ?? 0) + 1)
  }

  const orgCountries = new Map<
    string,
    { country: string; orgs: number; activated: number; paid: number }
  >()
  for (const o of realOrgs) {
    const key = countryKey(o.country) || 'unknown'
    const row = orgCountries.get(key) ?? {
      country: o.country?.trim() || 'unknown',
      orgs: 0,
      activated: 0,
      paid: 0,
    }
    row.orgs++
    if (o.stage === 'activated') row.activated++
    if (o.paid) row.paid++
    orgCountries.set(key, row)
  }

  return {
    generatedAt: now.toISOString(),
    accounts: {
      total: real.length,
      parents: real.filter((p) => p.role === 'parent').length,
      staff: real.filter((p) => p.role !== 'parent').length,
      active30: real.filter((p) => p.active30).length,
      test: people.length - real.length,
    },
    byCountry,
    byPlatform: [...platforms.entries()]
      .map(([platform, accounts]) => ({ platform, accounts }))
      .sort((a, b) => b.accounts - a.accounts),
    byProvider: [...providers.entries()]
      .map(([provider, accounts]) => ({ provider, accounts }))
      .sort((a, b) => b.accounts - a.accounts),
    orgs: {
      total: realOrgs.length,
      paid: realOrgs.filter((o) => o.paid).length,
      test: orgs.length - realOrgs.length,
    },
    byStage: STAGES.map((stage) => ({
      stage,
      orgs: realOrgs.filter((o) => o.stage === stage).length,
    })),
    orgsByCountry: [...orgCountries.values()].sort(
      (a, b) => Number(a.country === 'unknown') - Number(b.country === 'unknown') || b.orgs - a.orgs
    ),
    countryUnknown: real.filter((p) => !p.country).length,
  }
}
