/**
 * The founder's numbers: who signs up, who does something useful, how the base grows.
 *
 * Pure, so every rule is unit-tested; `metricsLoader.ts` is the only part that reads the
 * database. Test accounts and test organizations (segments.ts) are left out of every number
 * here and counted apart.
 *
 * "Active" means a useful action that day (usefulActions.ts), never just opening the app:
 * - recorded by the server as staff and parents work (`userActivityDays.useful`, from
 *   December 2026);
 * - parents' completed home tasks (`tasks`, which carry their day), back to the start.
 * Opening the app (`userActivityDays.opened`, `dailyTasks`, the Auth session) is reported
 * apart as "opened".
 */
import {
  DAY_MS,
  addDays,
  dayOf,
  daysOf,
  growthPct,
  inRange,
  previousRange,
  weekOf,
  type DayRange,
} from './days.js'
import {
  computeSegments,
  findTests,
  type SegmentOrg,
  type SegmentUser,
  type Segments,
  type TestConfig,
} from './segments.js'

export const PROVIDERS = ['password', 'google', 'apple', 'phone', 'other'] as const
export type Provider = (typeof PROVIDERS)[number]

export const WEEKS_SHOWN = 12
export const COHORTS_SHOWN = 8
export const RETENTION_WEEKS = 8

export interface MetricsUser extends SegmentUser {
  createdAt: Date | null
  /** Last session refresh or sign-in: when the app was last open. */
  lastActiveAt: Date | null
  provider: Provider
}
export interface MetricsOrg extends SegmentOrg {
  createdAt: Date | null
}
/** An account opened Nuroo, or did something useful, on this day. */
export interface ActivityDay {
  uid: string
  day: string
  useful: boolean
}
export interface MetricsInputs {
  users: MetricsUser[]
  orgs: MetricsOrg[]
  activity: ActivityDay[]
  testConfig: TestConfig
}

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
  /** Share of the cohort with a useful action in week 0, 1, … after signing up; null for weeks to come. */
  weeks: (number | null)[]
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
  /** What is marked as test by hand, to edit it. */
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
  /** Useful action today, in the last 7 and the last 30 days. */
  activeNow: { dau: number; wau: number; mau: number; stickinessPct: number | null }
  /** Opened the app (any reason), from the last session. */
  openedNow: { dau: number; wau: number; mau: number }
  activeParents: { count: number; previous: number; growthPct: number | null; avgDaily: number }
  activeStaff: { count: number; previous: number; growthPct: number | null }
  byDay: DayPoint[]
  weekly: WeekPoint[]
  retention: Cohort[]
}

/** The first day of activity a report over this range looks at (weeks, cohorts, the last 30 days). */
export function activitySince(range: DayRange, today: string): string {
  const firstWeek = addDays(weekOf(range.to), -7 * (Math.max(WEEKS_SHOWN, COHORTS_SHOWN) - 1))
  return [previousRange(range).from, firstWeek, addDays(today, -29)].sort()[0]
}

const pct = (part: number, whole: number): number | null =>
  whole > 0 ? Math.round((part / whole) * 100) : null

export function computeMetrics(inputs: MetricsInputs, range: DayRange, now: Date): MetricsReport {
  const today = dayOf(now)
  const previous = previousRange(range)
  const tests = findTests(inputs.users, inputs.orgs, inputs.testConfig)
  const segments = computeSegments(inputs.users, inputs.orgs, tests)
  const users = inputs.users.filter((u) => !tests.uids.has(u.uid))
  // Customers: organizations with an owner, not imported cards and not test ones.
  const orgs = inputs.orgs.filter(
    (o) =>
      !tests.orgIds.has(o.id) &&
      o.hasOwner &&
      o.status !== 'unclaimed' &&
      o.status !== 'pending_verification'
  )
  const staffIds = new Set(users.filter((u) => u.staff).map((u) => u.uid))
  const signupDay = new Map<string, string>() // uid -> day
  for (const u of users) if (u.createdAt) signupDay.set(u.uid, dayOf(u.createdAt))

  // ── sign-ups ──
  const signups = { total: 0, parents: 0, staff: 0, previousTotal: 0 }
  const byProvider = Object.fromEntries(PROVIDERS.map((p) => [p, 0])) as Record<Provider, number>
  const dayIndex = new Map(daysOf(range).map((day, i) => [day, i]))
  const byDay: DayPoint[] = [...dayIndex.keys()].map((day) => ({
    day,
    parents: 0,
    staff: 0,
    activeParents: 0,
    activeStaff: 0,
  }))
  for (const u of users) {
    const day = signupDay.get(u.uid)
    if (!day) continue
    if (inRange(day, previous)) signups.previousTotal++
    if (!inRange(day, range)) continue
    signups.total++
    byProvider[u.provider]++
    const point = byDay[dayIndex.get(day) as number]
    if (u.staff) {
      signups.staff++
      point.staff++
    } else {
      signups.parents++
      point.parents++
    }
  }

  // ── useful actions by day ──
  const realUids = new Set(users.map((u) => u.uid))
  const activeDays = new Map<string, Set<string>>() // day -> uids
  const activeWeeks = new Map<string, Set<string>>() // uid -> weeks
  for (const a of inputs.activity) {
    if (!a.useful || !realUids.has(a.uid)) continue
    let uids = activeDays.get(a.day)
    if (!uids) activeDays.set(a.day, (uids = new Set()))
    uids.add(a.uid)
    let weeks = activeWeeks.get(a.uid)
    if (!weeks) activeWeeks.set(a.uid, (weeks = new Set()))
    weeks.add(weekOf(a.day))
  }
  /** Distinct parents and staff with a useful action on any day of a range. */
  const distinctActive = (r: DayRange) => {
    const uids = new Set<string>()
    for (const [day, set] of activeDays) if (inRange(day, r)) for (const uid of set) uids.add(uid)
    const staff = [...uids].filter((uid) => staffIds.has(uid)).length
    return { parents: uids.size - staff, staff, all: uids.size }
  }
  let activeDaySum = 0
  for (const point of byDay) {
    const uids = activeDays.get(point.day) ?? new Set<string>()
    point.activeStaff = [...uids].filter((uid) => staffIds.has(uid)).length
    point.activeParents = uids.size - point.activeStaff
    activeDaySum += point.activeParents
  }
  // Days still to come in the range do not dilute the average.
  const elapsedDays = byDay.filter((p) => p.day <= today).length
  const active = distinctActive(range)
  const activeBefore = distinctActive(previous)
  const lastDays = (n: number) => distinctActive({ from: addDays(today, -(n - 1)), to: today }).all
  const [dau, wau, mau] = [lastDays(1), lastDays(7), lastDays(30)]

  // ── opened the app (sessions) ──
  const opened = { dau: 0, wau: 0, mau: 0 }
  for (const u of users) {
    const t = u.lastActiveAt?.getTime()
    if (t === undefined || t > now.getTime() + DAY_MS) continue
    if (t >= now.getTime() - DAY_MS) opened.dau++
    if (t >= now.getTime() - 7 * DAY_MS) opened.wau++
    if (t >= now.getTime() - 30 * DAY_MS) opened.mau++
  }

  // ── organizations ──
  const orgDays = orgs.flatMap((o) => (o.createdAt ? [dayOf(o.createdAt)] : []))
  const newOrgs = orgDays.filter((d) => inRange(d, range)).length
  const newOrgsPrevious = orgDays.filter((d) => inRange(d, previous)).length

  // ── weeks, ending with the week of the last day of the range ──
  const lastWeek = weekOf(range.to)
  const weekly: WeekPoint[] = []
  for (let i = WEEKS_SHOWN - 1; i >= 0; i--) {
    const week = addDays(lastWeek, -7 * i)
    const span = { from: week, to: addDays(week, 6) }
    const weekActive = distinctActive(span)
    weekly.push({
      week,
      signups: [...signupDay.values()].filter((d) => inRange(d, span)).length,
      signupGrowthPct: null,
      newOrgs: orgDays.filter((d) => inRange(d, span)).length,
      activeParents: weekActive.parents,
      activeStaff: weekActive.staff,
    })
  }
  weekly.forEach((w, i) => {
    if (i > 0) w.signupGrowthPct = growthPct(w.signups, weekly[i - 1].signups)
  })

  // ── retention: parents by the week they signed up ──
  const thisWeek = weekOf(today)
  const retention: Cohort[] = []
  for (let i = COHORTS_SHOWN - 1; i >= 0; i--) {
    const week = addDays(lastWeek, -7 * i)
    const members = users.filter((u) => {
      const day = signupDay.get(u.uid)
      return !u.staff && day !== undefined && weekOf(day) === week
    })
    const weeks: (number | null)[] = []
    for (let k = 0; k < RETENTION_WEEKS; k++) {
      const target = addDays(week, 7 * k)
      if (target > thisWeek || members.length === 0) {
        weeks.push(null)
        continue
      }
      const back = members.filter((u) => activeWeeks.get(u.uid)?.has(target)).length
      weeks.push(pct(back, members.length))
    }
    retention.push({ week, size: members.length, weeks })
  }

  return {
    generatedAt: now.toISOString(),
    today,
    range,
    previous,
    totals: {
      users: users.length,
      parents: users.length - staffIds.size,
      staff: staffIds.size,
      orgs: orgs.length,
      paidOrgs: segments.orgs.paid,
      childrenInOrgs: orgs.reduce((sum, o) => sum + o.realChildren, 0),
    },
    segments,
    testConfig: inputs.testConfig,
    signups: {
      ...signups,
      growthPct: growthPct(signups.total, signups.previousTotal),
      byProvider,
    },
    newOrgs: {
      count: newOrgs,
      previous: newOrgsPrevious,
      growthPct: growthPct(newOrgs, newOrgsPrevious),
    },
    activeNow: { dau, wau, mau, stickinessPct: pct(dau, mau) },
    openedNow: opened,
    activeParents: {
      count: active.parents,
      previous: activeBefore.parents,
      growthPct: growthPct(active.parents, activeBefore.parents),
      avgDaily: elapsedDays > 0 ? Math.round((activeDaySum / elapsedDays) * 10) / 10 : 0,
    },
    activeStaff: {
      count: active.staff,
      previous: activeBefore.staff,
      growthPct: growthPct(active.staff, activeBefore.staff),
    },
    byDay,
    weekly,
    retention,
  }
}
