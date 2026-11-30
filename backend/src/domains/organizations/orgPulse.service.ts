import type { Firestore } from 'firebase-admin/firestore'

/**
 * "Pulse" — the founder's weekly view of whether organizations and the parents
 * they invite are actually getting into Nuroo.
 *
 * The numbers come from Firestore (the source of truth for organizations,
 * children and invites), not from Amplitude: product analytics can be blocked or
 * miss events, and it knows nothing about which organization a family belongs to.
 * `computePulse` is pure so every rule below is covered by unit tests;
 * `loadPulseInputs` is the only part that touches the database.
 */

const DAY_MS = 86_400_000

/** Organizations beyond this are ignored — a guard, not an expected limit. */
export const MAX_PULSE_ORGS = 300
const ORG_READ_CHUNK = 10

// Health thresholds (days)
export const SETUP_GRACE_DAYS = 3
export const INVITE_GRACE_DAYS = 3
export const QUIET_DAYS = 14
export const REQUEST_GRACE_DAYS = 2
const MIN_INVITES_FOR_STUCK = 3
const POSTS_LOOKBACK_DAYS = 60

export interface PulseOrgInput {
  id: string
  name: string
  createdAt: Date | null
}
export interface PulseChildInput {
  orgId: string
  createdAt: Date | null
  /** A parent has claimed this child. */
  connected: boolean
}
export interface PulseInviteInput {
  orgId: string
  /** pending | claimed | pending_review | revoked */
  status: string
  createdAt: Date | null
  claimedAt: Date | null
  /** Earliest time the parent looked at the invite (web or app), when recorded. */
  openedAt: Date | null
}
export interface PulsePostInput {
  orgId: string
  createdAt: Date
}
/** A parent who came through the organization's group link. */
export interface PulseJoinRequestInput {
  orgId: string
  /** pending | approved | rejected */
  status: string
  createdAt: Date | null
  decidedAt: Date | null
}
export interface PulseInputs {
  orgs: PulseOrgInput[]
  children: PulseChildInput[]
  invites: PulseInviteInput[]
  posts: PulsePostInput[]
  joinRequests: PulseJoinRequestInput[]
}

export type OrgHealth = 'healthy' | 'warning' | 'risk' | 'new'

export interface PulseOrgRow {
  orgId: string
  name: string
  createdAt: string | null
  children: number
  connectedParents: number
  invitesSent: number
  invitesClaimed: number
  /** Parents of the group link waiting for a decision. */
  waitingRequests: number
  postsInWindow: number
  lastPostAt: string | null
  health: OrgHealth
  reason: string
}

export interface PeriodCounts {
  newOrganizations: number
  newChildren: number
  invitesCreated: number
  invitesClaimed: number
  postsPublished: number
  /** Parents connected through the group link (automatically or after a decision). */
  parentsJoinedByLink: number
}

export interface PulseReport {
  generatedAt: string
  windowDays: number
  totals: {
    organizations: number
    /** Organizations that published something in the last 7 days. */
    activeOrganizations: number
    children: number
    connectedParents: number
    invitesSent: number
    invitesClaimed: number
    /** Parents of the group link waiting for a decision, platform-wide. */
    waitingRequests: number
  }
  period: PeriodCounts
  previous: PeriodCounts
  /** Invites created in the window, and how far they got. */
  funnel: {
    created: number
    opened: number
    claimed: number
    pendingReview: number
  }
  orgs: PulseOrgRow[]
}

const inRange = (date: Date | null, from: number, to: number) =>
  !!date && date.getTime() >= from && date.getTime() < to

function daysBetween(later: number, earlier: Date | null): number {
  return earlier ? (later - earlier.getTime()) / DAY_MS : Number.POSITIVE_INFINITY
}

interface OrgFacts {
  now: number
  orgCreatedAt: Date | null
  children: number
  connected: number
  invitesSent: number
  invitesClaimed: number
  firstInviteAt: Date | null
  lastPostAt: Date | null
  /** Oldest parent request (group link) still waiting for a person. */
  oldestPendingRequestAt: Date | null
}

/** One primary reason per organization, most serious first. Exported for tests. */
export function assessOrgHealth(f: OrgFacts): { health: OrgHealth; reason: string } {
  const orgAgeDays = daysBetween(f.now, f.orgCreatedAt)

  // A parent who is waiting for an answer is the most actionable thing there is.
  if (
    f.oldestPendingRequestAt &&
    daysBetween(f.now, f.oldestPendingRequestAt) >= REQUEST_GRACE_DAYS
  ) {
    return { health: 'warning', reason: 'Заявки родителей ждут решения' }
  }

  if (f.children === 0) {
    return orgAgeDays >= SETUP_GRACE_DAYS
      ? { health: 'risk', reason: 'Не добавили ни одного ребёнка' }
      : { health: 'new', reason: 'Только начали настройку' }
  }

  if (f.invitesSent === 0 && f.connected === 0) {
    return { health: 'warning', reason: 'Дети добавлены, приглашений нет' }
  }

  if (
    f.invitesSent >= MIN_INVITES_FOR_STUCK &&
    f.invitesClaimed === 0 &&
    daysBetween(f.now, f.firstInviteAt) >= INVITE_GRACE_DAYS
  ) {
    return { health: 'risk', reason: 'Родители не подключились' }
  }

  if (f.connected > 0) {
    if (!f.lastPostAt) return { health: 'warning', reason: 'Публикаций пока нет' }
    if (daysBetween(f.now, f.lastPostAt) >= QUIET_DAYS) {
      return { health: 'warning', reason: `Нет публикаций ${QUIET_DAYS}+ дней` }
    }
  }

  return { health: 'healthy', reason: 'Всё в порядке' }
}

const HEALTH_ORDER: Record<OrgHealth, number> = { risk: 0, warning: 1, new: 2, healthy: 3 }

export function computePulse(inputs: PulseInputs, now: Date, windowDays: number): PulseReport {
  const nowMs = now.getTime()
  const windowMs = windowDays * DAY_MS
  const curFrom = nowMs - windowMs
  const prevFrom = nowMs - 2 * windowMs
  const future = nowMs + DAY_MS // tolerate small clock skew on "created just now"

  // A revoked invite was replaced by a newer one for the same child.
  const invites = inputs.invites.filter((i) => i.status !== 'revoked')

  const countPeriod = (from: number, to: number): PeriodCounts => ({
    newOrganizations: inputs.orgs.filter((o) => inRange(o.createdAt, from, to)).length,
    newChildren: inputs.children.filter((c) => inRange(c.createdAt, from, to)).length,
    invitesCreated: invites.filter((i) => inRange(i.createdAt, from, to)).length,
    invitesClaimed: invites.filter((i) => i.status === 'claimed' && inRange(i.claimedAt, from, to))
      .length,
    postsPublished: inputs.posts.filter((p) => inRange(p.createdAt, from, to)).length,
    parentsJoinedByLink: inputs.joinRequests.filter(
      (r) => r.status === 'approved' && inRange(r.decidedAt ?? r.createdAt, from, to)
    ).length,
  })

  const cohort = invites.filter((i) => inRange(i.createdAt, curFrom, future))
  const funnel = {
    created: cohort.length,
    // A claimed invite was obviously opened, even if opens were not recorded yet.
    opened: cohort.filter(
      (i) => i.openedAt || i.status === 'claimed' || i.status === 'pending_review'
    ).length,
    claimed: cohort.filter((i) => i.status === 'claimed').length,
    pendingReview: cohort.filter((i) => i.status === 'pending_review').length,
  }

  const orgIdSet = new Set(inputs.orgs.map((o) => o.id))
  const sevenDaysAgo = nowMs - 7 * DAY_MS
  const activeOrgIds = new Set(
    inputs.posts.filter((p) => p.createdAt.getTime() >= sevenDaysAgo).map((p) => p.orgId)
  )

  const rows: PulseOrgRow[] = inputs.orgs.map((org) => {
    const kids = inputs.children.filter((c) => c.orgId === org.id)
    const orgInvites = invites.filter((i) => i.orgId === org.id)
    const orgPosts = inputs.posts.filter((p) => p.orgId === org.id)
    const waiting = inputs.joinRequests.filter((r) => r.orgId === org.id && r.status === 'pending')
    const oldestWaiting = waiting.reduce<Date | null>(
      (oldest, r) => (r.createdAt && (!oldest || r.createdAt < oldest) ? r.createdAt : oldest),
      null
    )
    const connected = kids.filter((c) => c.connected).length
    const claimed = orgInvites.filter((i) => i.status === 'claimed').length
    const lastPost = orgPosts.reduce<Date | null>(
      (latest, p) => (!latest || p.createdAt > latest ? p.createdAt : latest),
      null
    )
    const firstInvite = orgInvites.reduce<Date | null>(
      (earliest, i) =>
        i.createdAt && (!earliest || i.createdAt < earliest) ? i.createdAt : earliest,
      null
    )
    const { health, reason } = assessOrgHealth({
      now: nowMs,
      orgCreatedAt: org.createdAt,
      children: kids.length,
      connected,
      invitesSent: orgInvites.length,
      invitesClaimed: claimed,
      firstInviteAt: firstInvite,
      lastPostAt: lastPost,
      oldestPendingRequestAt: oldestWaiting,
    })
    return {
      orgId: org.id,
      name: org.name,
      createdAt: org.createdAt ? org.createdAt.toISOString() : null,
      children: kids.length,
      connectedParents: connected,
      invitesSent: orgInvites.length,
      invitesClaimed: claimed,
      waitingRequests: waiting.length,
      postsInWindow: orgPosts.filter((p) => inRange(p.createdAt, curFrom, future)).length,
      lastPostAt: lastPost ? lastPost.toISOString() : null,
      health,
      reason,
    }
  })

  rows.sort(
    (a, b) => HEALTH_ORDER[a.health] - HEALTH_ORDER[b.health] || a.name.localeCompare(b.name, 'ru')
  )

  return {
    generatedAt: now.toISOString(),
    windowDays,
    totals: {
      organizations: inputs.orgs.length,
      activeOrganizations: inputs.orgs.filter((o) => activeOrgIds.has(o.id)).length,
      children: inputs.children.length,
      connectedParents: inputs.children.filter((c) => c.connected).length,
      invitesSent: invites.length,
      invitesClaimed: invites.filter((i) => i.status === 'claimed').length,
      waitingRequests: inputs.joinRequests.filter(
        (r) => r.status === 'pending' && orgIdSet.has(r.orgId)
      ).length,
    },
    period: countPeriod(curFrom, future),
    previous: countPeriod(prevFrom, curFrom),
    funnel,
    orgs: rows,
  }
}

// ── Database reads ───────────────────────────────────────────────────────────

function toDate(value: unknown): Date | null {
  if (value && typeof (value as { toDate?: unknown }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate()
  }
  return value instanceof Date ? value : null
}

function earliest(a: Date | null, b: Date | null): Date | null {
  if (a && b) return a < b ? a : b
  return a ?? b
}

/**
 * Reads what `computePulse` needs. Reads are narrowed to the fields used, and the
 * per-organization subcollections are fetched a few at a time. This is a full scan
 * and fine for tens to a few hundred organizations; the route caches the result.
 * Past that, keep running counters per organization instead.
 */
export async function loadPulseInputs(
  db: Firestore,
  now: Date,
  windowDays: number
): Promise<PulseInputs> {
  // Wide enough for both comparison windows and for the "quiet for N days" rule.
  const postsSince = new Date(
    now.getTime() - Math.max(2 * windowDays, POSTS_LOOKBACK_DAYS) * DAY_MS
  )

  const orgSnap = await db
    .collection('organizations')
    .select('name', 'status', 'isActive', 'createdAt')
    .get()
  // Marketplace listings nobody owns yet are not customers.
  const orgs: PulseOrgInput[] = orgSnap.docs
    .filter((d) => d.data().status !== 'unclaimed' && d.data().isActive !== false)
    .slice(0, MAX_PULSE_ORGS)
    .map((d) => ({
      id: d.id,
      name: String(d.data().name ?? d.id),
      createdAt: toDate(d.data().createdAt),
    }))
  const orgIds = new Set(orgs.map((o) => o.id))

  const inviteSnap = await db
    .collection('childInvites')
    .select('orgId', 'status', 'createdAt', 'claimedAt', 'webOpenedAt', 'appOpenedAt')
    .get()
  const invites: PulseInviteInput[] = inviteSnap.docs
    .filter((d) => orgIds.has(String(d.data().orgId)))
    .map((d) => {
      const data = d.data()
      return {
        orgId: String(data.orgId),
        status: String(data.status ?? 'pending'),
        createdAt: toDate(data.createdAt),
        claimedAt: toDate(data.claimedAt),
        openedAt: earliest(toDate(data.webOpenedAt), toDate(data.appOpenedAt)),
      }
    })

  const children: PulseChildInput[] = []
  const posts: PulsePostInput[] = []
  const joinRequests: PulseJoinRequestInput[] = []
  for (let i = 0; i < orgs.length; i += ORG_READ_CHUNK) {
    await Promise.all(
      orgs.slice(i, i + ORG_READ_CHUNK).map(async (org) => {
        const [childSnap, postSnap, requestSnap] = await Promise.all([
          db
            .collection(`organizations/${org.id}/children`)
            .select('createdAt', 'parentUserId')
            .get(),
          db
            .collection(`organizations/${org.id}/posts`)
            .where('createdAt', '>=', postsSince)
            .select('createdAt')
            .get(),
          db
            .collection(`organizations/${org.id}/joinRequests`)
            .select('status', 'createdAt', 'decidedAt')
            .get(),
        ])
        for (const r of requestSnap.docs) {
          joinRequests.push({
            orgId: org.id,
            status: String(r.data().status ?? 'pending'),
            createdAt: toDate(r.data().createdAt),
            decidedAt: toDate(r.data().decidedAt),
          })
        }
        for (const c of childSnap.docs) {
          children.push({
            orgId: org.id,
            createdAt: toDate(c.data().createdAt),
            connected: !!c.data().parentUserId,
          })
        }
        for (const p of postSnap.docs) {
          const createdAt = toDate(p.data().createdAt)
          if (createdAt) posts.push({ orgId: org.id, createdAt })
        }
      })
    )
  }

  return { orgs, children, invites, posts, joinRequests }
}
