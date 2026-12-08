/**
 * Who is who, so the numbers count real customers only.
 *
 * Organizations go through stages, each one inside the one before:
 *   imported card (a public listing nobody has claimed) → confirmed (has an owner) →
 *   onboarding (added a real child, invited a family or a colleague) →
 *   activated (a real parent is connected to a real child).
 * Paid is counted apart: a centre can pay before it is activated.
 *
 * Parents: without a child → with a child (a profile of their own or one linked by a
 * centre) → connected to a real centre.
 *
 * Test accounts — the team's own, demo data, blocked accounts and accounts marked by hand — are counted apart
 * and left out of every other number.
 */

/** Addresses of the team, of demo data and of throwaway inboxes. */
const TEST_DOMAINS =
  /(^|\.)(usenuroo\.com|nuroo\.app|example\.(com|org|net)|test\.com|mail-tester\.com|mailinator\.com|yopmail\.com)$/i
const TEST_ORG_NAME = /(^|[^\p{L}])(test|тест|demo|демо)([^\p{L}]|$)/iu

export interface TestConfig {
  /** Organizations marked as test by hand. */
  orgIds: string[]
  /** Accounts marked as test by hand, by email (lower case). */
  emails: string[]
}

export interface SegmentUser {
  uid: string
  email: string
  staff: boolean
  /** A platform admin. */
  admin: boolean
  /** Demo data created by the old demo seed. */
  demo: boolean
  /** Blocked by a platform admin (spam, fake, leftovers). */
  blocked: boolean
  /** Has a child profile in the app. */
  hasChild: boolean
}

export interface SegmentOrg {
  id: string
  name: string
  /** `unclaimed` (an imported card), `pending_verification` (a claim waiting), … */
  status: string | null
  hasOwner: boolean
  memberUids: string[]
  /** Children who are not demo data. */
  realChildren: number
  /** Parents of real children, by account. */
  parentUids: string[]
  invitesSent: number
  paid: boolean
}

export type TestReason = 'admin' | 'blocked' | 'domain' | 'demo' | 'marked' | 'name' | 'team_only'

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

export function testReasonOfUser(u: SegmentUser, config: TestConfig): TestReason | null {
  if (u.admin) return 'admin'
  if (u.blocked) return 'blocked'
  if (config.emails.includes(u.email.toLowerCase())) return 'marked'
  if (u.demo) return 'demo'
  const domain = u.email.split('@')[1] ?? ''
  if (domain && TEST_DOMAINS.test(domain)) return 'domain'
  return null
}

export function testReasonOfOrg(
  o: SegmentOrg,
  testUids: Set<string>,
  config: TestConfig
): TestReason | null {
  if (config.orgIds.includes(o.id)) return 'marked'
  if (TEST_ORG_NAME.test(o.name)) return 'name'
  if (o.memberUids.length > 0 && o.memberUids.every((uid) => testUids.has(uid))) return 'team_only'
  return null
}

/** Test accounts and test organizations, found once and used by every number. */
export function findTests(users: SegmentUser[], orgs: SegmentOrg[], config: TestConfig) {
  const accounts: Segments['testAccounts'] = []
  for (const u of users) {
    const reason = testReasonOfUser(u, config)
    if (reason) accounts.push({ uid: u.uid, email: u.email, reason })
  }
  const uids = new Set(accounts.map((a) => a.uid))
  const testOrgs: Segments['testOrgs'] = []
  for (const o of orgs) {
    const reason = testReasonOfOrg(o, uids, config)
    if (reason) testOrgs.push({ id: o.id, name: o.name, reason })
  }
  return { accounts, uids, testOrgs, orgIds: new Set(testOrgs.map((o) => o.id)) }
}

export function computeSegments(
  users: SegmentUser[],
  orgs: SegmentOrg[],
  tests: ReturnType<typeof findTests>
): Segments {
  const realOrgs = orgs.filter((o) => !tests.orgIds.has(o.id))
  const isRealParent = (uid: string) => !tests.uids.has(uid)

  const imported = realOrgs.filter((o) => o.status === 'unclaimed')
  const awaitingClaim = realOrgs.filter((o) => o.status === 'pending_verification')
  const confirmed = realOrgs.filter(
    (o) => o.hasOwner && o.status !== 'unclaimed' && o.status !== 'pending_verification'
  )
  const onboarding = confirmed.filter(
    (o) => o.realChildren > 0 || o.invitesSent > 0 || o.memberUids.length > 1
  )
  const connectedByOrg = (o: SegmentOrg) => o.parentUids.filter(isRealParent)
  const activated = onboarding.filter((o) => connectedByOrg(o).length > 0)

  const connected = new Set(activated.flatMap(connectedByOrg))
  const parents = users.filter((u) => !u.staff && !tests.uids.has(u.uid))
  const withChild = parents.filter((u) => u.hasChild || connected.has(u.uid))

  return {
    orgs: {
      imported: imported.length,
      awaitingClaim: awaitingClaim.length,
      confirmed: confirmed.length,
      onboarding: onboarding.length,
      activated: activated.length,
      paid: realOrgs.filter((o) => o.paid).length,
      test: tests.testOrgs.length,
    },
    parents: {
      total: parents.length,
      withoutChild: parents.length - withChild.length,
      withChild: withChild.length,
      connected: parents.filter((u) => connected.has(u.uid)).length,
      test: users.filter((u) => !u.staff && tests.uids.has(u.uid)).length,
    },
    testAccounts: tests.accounts.sort((a, b) => a.email.localeCompare(b.email)),
    testOrgs: tests.testOrgs.sort((a, b) => a.name.localeCompare(b.name)),
  }
}
