import type { Auth, UserRecord } from 'firebase-admin/auth'
import type { Firestore } from 'firebase-admin/firestore'

import { ACTIVITY_COLLECTION } from './activity.js'
import { isDay } from './days.js'
import type { ActivityDay, MetricsInputs, MetricsOrg, MetricsUser, Provider } from './metrics.js'
import type { TestConfig } from './segments.js'

/** A guard against an unexpectedly huge user base, not an expected limit. */
const MAX_USERS = 100_000
const PAID_STATUSES = new Set(['active', 'manual_active'])
/** Test accounts and organizations marked by hand. Server-only (see firestore.rules). */
export const TEST_CONFIG_DOC = 'system/analytics'

export function toDate(value: unknown): Date | null {
  if (!value) return null
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value
  if (typeof (value as { toDate?: unknown }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate()
  }
  if (typeof value === 'string' || typeof value === 'number') {
    const d = new Date(value)
    return Number.isNaN(d.getTime()) ? null : d
  }
  return null
}

function providerOf(user: UserRecord): Provider {
  const ids = user.providerData.map((p) => p.providerId)
  if (ids.includes('apple.com')) return 'apple'
  if (ids.includes('google.com')) return 'google'
  if (ids.includes('phone')) return 'phone'
  if (ids.includes('password')) return 'password'
  return 'other'
}

function latest(...values: (string | undefined | null)[]): Date | null {
  const times = values.flatMap((v) => (v ? [toDate(v)] : [])).filter((d): d is Date => !!d)
  return times.length ? new Date(Math.max(...times.map((d) => d.getTime()))) : null
}

/** An organization pays when its subscription is live and has not run out. */
export function isPaidOrg(billing: unknown, now: Date): boolean {
  if (!billing || typeof billing !== 'object') return false
  const b = billing as { status?: unknown; currentPeriodEnd?: unknown }
  if (!PAID_STATUSES.has(String(b.status))) return false
  const end = toDate(b.currentPeriodEnd)
  return !end || end.getTime() > now.getTime()
}

/** A child profile the parent filled in the app. */
export function hasOwnChild(doc: Record<string, unknown> | undefined): boolean {
  if (!doc || doc.onboardingCompleted !== true) return false
  return !!(doc.childName || doc.age || doc.diagnosis)
}

const clean = (list: unknown): string[] =>
  Array.isArray(list) ? list.filter((v): v is string => typeof v === 'string') : []

export async function loadTestConfig(db: Firestore): Promise<TestConfig> {
  const snap = await db.doc(TEST_CONFIG_DOC).get()
  const data = snap.data() ?? {}
  return { orgIds: clean(data.testOrgIds), emails: clean(data.testEmails) }
}

export async function saveTestConfig(db: Firestore, config: TestConfig, uid: string) {
  await db.doc(TEST_CONFIG_DOC).set(
    {
      testOrgIds: config.orgIds,
      testEmails: config.emails,
      updatedAt: new Date(),
      updatedBy: uid,
    },
    { merge: true }
  )
}

/** `organizations/{orgId}/{name}/{id}` → orgId; anything else (a same-named collection elsewhere) → null. */
function orgOfPath(path: string, name: string): string | null {
  const parts = path.split('/')
  return parts.length === 4 && parts[0] === 'organizations' && parts[2] === name ? parts[1] : null
}

/**
 * Reads everything `computeMetrics` needs: all accounts from Auth (paged, 1000 at a time)
 * and narrow field selections from Firestore, activity only from `activitySince` on. A few
 * thousand records each today; the route caches the result for a few minutes.
 */
export async function loadMetricsInputs(
  db: Firestore,
  auth: Auth,
  now: Date,
  activitySince: string
): Promise<MetricsInputs> {
  const [
    staffSnap,
    profileSnap,
    orgSnap,
    memberSnap,
    childSnap,
    inviteSnap,
    dailySnap,
    taskSnap,
    visitSnap,
    testConfig,
  ] = await Promise.all([
    db.collection('specialists').select('uid').get(),
    db
      .collection('users')
      .select('onboardingCompleted', 'childName', 'age', 'diagnosis', 'isDemo', 'platformRole')
      .get(),
    db
      .collection('organizations')
      .select('name', 'status', 'isActive', 'createdAt', 'billing', 'createdBy', 'claimedBy')
      .get(),
    db.collectionGroup('members').select().get(),
    db.collectionGroup('children').select('parentUserId', 'isDemo').get(),
    db.collection('childInvites').select('orgId').get(),
    db.collection('dailyTasks').where('date', '>=', activitySince).select('userId', 'date').get(),
    db
      .collection('tasks')
      .where('dailyId', '>=', activitySince)
      .select('userId', 'dailyId', 'completed')
      .get(),
    db
      .collection(ACTIVITY_COLLECTION)
      .where('day', '>=', activitySince)
      .select('uid', 'day', 'useful')
      .get(),
    loadTestConfig(db),
  ])

  const staff = new Set<string>()
  for (const d of staffSnap.docs) staff.add(String(d.data().uid ?? d.id))
  const profiles = new Map(profileSnap.docs.map((d) => [d.id, d.data()]))

  const users: MetricsUser[] = []
  let pageToken: string | undefined
  do {
    const page = await auth.listUsers(1000, pageToken)
    for (const u of page.users) {
      const profile = profiles.get(u.uid)
      const claims = u.customClaims ?? {}
      users.push({
        uid: u.uid,
        email: (u.email ?? '').toLowerCase(),
        createdAt: toDate(u.metadata.creationTime),
        lastActiveAt: latest(u.metadata.lastRefreshTime, u.metadata.lastSignInTime),
        provider: providerOf(u),
        staff: staff.has(u.uid),
        admin:
          claims.platform_admin === true ||
          claims.superAdmin === true ||
          profile?.platformRole === 'platform_admin',
        demo: profile?.isDemo === true,
        blocked: u.disabled,
        hasChild: hasOwnChild(profile),
      })
    }
    pageToken = page.pageToken
  } while (pageToken && users.length < MAX_USERS)

  const members = new Map<string, string[]>()
  for (const d of memberSnap.docs) {
    const orgId = orgOfPath(d.ref.path, 'members')
    if (orgId) members.set(orgId, [...(members.get(orgId) ?? []), d.id])
  }
  const realChildren = new Map<string, number>()
  const parents = new Map<string, Set<string>>()
  for (const d of childSnap.docs) {
    const orgId = orgOfPath(d.ref.path, 'children')
    if (!orgId || d.data().isDemo === true) continue
    realChildren.set(orgId, (realChildren.get(orgId) ?? 0) + 1)
    const parent = d.data().parentUserId
    if (typeof parent === 'string' && parent) {
      if (!parents.has(orgId)) parents.set(orgId, new Set())
      parents.get(orgId)?.add(parent)
    }
  }
  const invites = new Map<string, number>()
  for (const d of inviteSnap.docs) {
    const orgId = String(d.data().orgId ?? '')
    if (orgId) invites.set(orgId, (invites.get(orgId) ?? 0) + 1)
  }

  // A switched-off organization is not counted anywhere.
  const orgs: MetricsOrg[] = orgSnap.docs
    .filter((d) => d.data().isActive !== false)
    .map((d) => {
      const o = d.data()
      return {
        id: d.id,
        name: String(o.name ?? d.id),
        status: typeof o.status === 'string' ? o.status : null,
        hasOwner: !!(o.createdBy || o.claimedBy),
        createdAt: toDate(o.createdAt),
        memberUids: members.get(d.id) ?? [],
        realChildren: realChildren.get(d.id) ?? 0,
        parentUids: [...(parents.get(d.id) ?? [])],
        invitesSent: invites.get(d.id) ?? 0,
        paid: isPaidOrg(o.billing, now),
      }
    })

  // The same account and day may come from several sources: the report counts distinct ones.
  const activity: ActivityDay[] = []
  for (const d of dailySnap.docs) {
    const { userId, date } = d.data()
    if (typeof userId === 'string' && isDay(date))
      activity.push({ uid: userId, day: date, useful: false })
  }
  for (const d of taskSnap.docs) {
    const { userId, dailyId, completed } = d.data()
    if (completed === true && typeof userId === 'string' && isDay(dailyId)) {
      activity.push({ uid: userId, day: dailyId, useful: true })
    }
  }
  for (const d of visitSnap.docs) {
    const { uid, day, useful } = d.data()
    if (typeof uid === 'string' && isDay(day)) activity.push({ uid, day, useful: useful === true })
  }

  return { users, orgs, activity, testConfig }
}
