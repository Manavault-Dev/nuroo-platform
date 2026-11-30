/**
 * What the dashboard tells someone who has just signed in: what they can start with one
 * click, what to do first in a new organization, and what needs a decision now.
 *
 * Pure, so the rules (who sees which action, when a step counts as done, what is worth
 * an alert and in what order) are unit-tested.
 */

export type DashboardRole = 'admin' | 'specialist'

const DAY_MS = 86_400_000

const withParams = (
  path: string,
  orgId: string | null | undefined,
  extra: Record<string, string> = {}
): string => {
  const params = new URLSearchParams()
  if (orgId) params.set('orgId', orgId)
  for (const [key, value] of Object.entries(extra)) params.set(key, value)
  const query = params.toString()
  return query ? `${path}?${query}` : path
}

// ── The children, counted ────────────────────────────────────────────────────

export interface ChildFacts {
  /** the parent who is connected to this child, if any */
  parentId?: string | null
  lastActiveDate?: string | null
  completedTasksCount: number
}

export interface ChildCounts {
  total: number
  /** a parent is connected */
  connected: number
  /** no parent yet: still to be invited */
  notInvited: number
  /** a parent is connected but has not started */
  waitingActivation: number
  activeThisWeek: number
  /** connected, but nothing for 14 days or more */
  inactive14: number
  tasksDone: number
}

export function countChildren(children: ChildFacts[], now: number = Date.now()): ChildCounts {
  const counts: ChildCounts = {
    total: children.length,
    connected: 0,
    notInvited: 0,
    waitingActivation: 0,
    activeThisWeek: 0,
    inactive14: 0,
    tasksDone: 0,
  }
  for (const child of children) {
    counts.tasksDone += child.completedTasksCount || 0
    const connected = !!child.parentId
    if (connected) counts.connected += 1
    else counts.notInvited += 1

    const last = child.lastActiveDate ? new Date(child.lastActiveDate).getTime() : NaN
    if (Number.isNaN(last)) {
      if (connected) counts.waitingActivation += 1
      continue
    }
    const days = Math.floor((now - last) / DAY_MS)
    if (days <= 7) counts.activeThisWeek += 1
    else if (days > 14 && connected) counts.inactive14 += 1
  }
  return counts
}

// ── One-click actions ────────────────────────────────────────────────────────

export type QuickActionId = 'post' | 'child' | 'invite' | 'group' | 'course' | 'event'

export interface QuickAction {
  id: QuickActionId
  href: string
  /** the one thing most people come to do */
  primary: boolean
}

/**
 * What can be started from the dashboard. An administrator can do everything; a
 * specialist does not add children or events (the organization does that for them).
 * Each link opens the target page with its form already open.
 */
export function quickActions(role: DashboardRole, orgId: string | null | undefined): QuickAction[] {
  const post: QuickAction = {
    id: 'post',
    href: withParams('/b2b/news', orgId, { new: '1' }),
    primary: true,
  }
  const invite: QuickAction = {
    id: 'invite',
    href: withParams('/b2b/invites', orgId),
    primary: false,
  }
  const group: QuickAction = {
    id: 'group',
    href: withParams('/b2b/groups', orgId, { new: '1' }),
    primary: false,
  }
  const course: QuickAction = {
    id: 'course',
    href: withParams('/b2b/courses/new', orgId),
    primary: false,
  }
  if (role === 'specialist') return [post, invite, group, course]

  return [
    post,
    { id: 'child', href: withParams('/b2b/children', orgId, { add: '1' }), primary: false },
    invite,
    group,
    course,
    { id: 'event', href: withParams('/b2b/events', orgId, { new: '1' }), primary: false },
  ]
}

// ── Getting started ──────────────────────────────────────────────────────────

export type StepId = 'children' | 'invite' | 'post' | 'team'

export interface GettingStartedStep {
  id: StepId
  done: boolean
  href: string
}

export interface GettingStarted {
  steps: GettingStartedStep[]
  done: number
  total: number
  /** every step is done: the list is no longer shown */
  complete: boolean
}

export function gettingStarted(input: {
  role: DashboardRole
  orgId: string | null | undefined
  children: ChildCounts
  postCount: number
  teamCount: number
}): GettingStarted {
  const { role, orgId, children, postCount, teamCount } = input
  const steps: GettingStartedStep[] = []
  if (role === 'admin') {
    steps.push({
      id: 'children',
      done: children.total > 0,
      href: withParams('/b2b/children', orgId, { add: '1' }),
    })
  }
  steps.push({
    id: 'invite',
    done: children.connected > 0,
    href: withParams('/b2b/invites', orgId),
  })
  steps.push({
    id: 'post',
    done: postCount > 0,
    href: withParams('/b2b/news', orgId, { new: '1' }),
  })
  if (role === 'admin') {
    steps.push({ id: 'team', done: teamCount > 0, href: withParams('/b2b/team', orgId) })
  }
  const done = steps.filter((s) => s.done).length
  return { steps, done, total: steps.length, complete: done === steps.length }
}

// ── What needs attention ─────────────────────────────────────────────────────

export type AttentionId =
  | 'joinRequests'
  | 'unreadReplies'
  | 'notInvited'
  | 'waitingActivation'
  | 'inactive'
  | 'completion'

export interface AttentionItem {
  id: AttentionId
  /** how many (for "completion": the percentage) */
  count: number
  href: string
  severity: 'alert' | 'info'
}

export const COMPLETION_TARGET = 80

/**
 * Things that need a person, most urgent first: someone is waiting for an answer
 * (parents asking to join, parents who wrote back), then families that are stuck.
 *
 * Nothing about getting started shows here while no family is connected: that is the
 * "getting started" list's job, and saying it twice would be noise.
 */
export function attentionItems(input: {
  orgId: string | null | undefined
  children: ChildCounts
  joinRequests: number
  unreadReplies: number
  /** average homework completion over the last week, when known */
  completionPct: number | null
}): AttentionItem[] {
  const { orgId, children, joinRequests, unreadReplies, completionPct } = input
  const items: AttentionItem[] = []

  if (joinRequests > 0) {
    items.push({
      id: 'joinRequests',
      count: joinRequests,
      href: withParams('/b2b/invites', orgId),
      severity: 'alert',
    })
  }
  if (unreadReplies > 0) {
    items.push({
      id: 'unreadReplies',
      count: unreadReplies,
      href: withParams('/b2b/news', orgId),
      severity: 'alert',
    })
  }
  const someoneConnected = children.connected > 0
  if (someoneConnected && children.notInvited > 0) {
    items.push({
      id: 'notInvited',
      count: children.notInvited,
      href: withParams('/b2b/invites', orgId),
      severity: 'info',
    })
  }
  if (children.waitingActivation > 0) {
    items.push({
      id: 'waitingActivation',
      count: children.waitingActivation,
      href: withParams('/b2b/children', orgId),
      severity: 'info',
    })
  }
  if (children.inactive14 > 0) {
    items.push({
      id: 'inactive',
      count: children.inactive14,
      href: withParams('/b2b/children', orgId),
      severity: 'alert',
    })
  }
  if (someoneConnected && completionPct !== null && completionPct < COMPLETION_TARGET) {
    items.push({
      id: 'completion',
      count: completionPct,
      href: withParams('/b2b/reports', orgId),
      severity: completionPct < 60 ? 'alert' : 'info',
    })
  }
  return items
}

// ── The numbers strip ────────────────────────────────────────────────────────

export type StatId = 'specialists' | 'children' | 'connected' | 'active'

export interface StatTile {
  id: StatId
  /** null: not known yet — the tile says when it will appear instead of "0" */
  value: number | null
}

/** Zero is shown as a number only where zero is a real answer. */
export function statTiles(input: {
  role: DashboardRole
  children: ChildCounts
  teamCount: number
}): StatTile[] {
  const { role, children, teamCount } = input
  const tiles: StatTile[] = []
  if (role === 'admin') tiles.push({ id: 'specialists', value: teamCount > 0 ? teamCount : null })
  tiles.push({ id: 'children', value: children.total > 0 ? children.total : null })
  tiles.push({ id: 'connected', value: children.connected > 0 ? children.connected : null })
  tiles.push({ id: 'active', value: children.connected > 0 ? children.activeThisWeek : null })
  return tiles
}

// ── Small helpers for the lists ──────────────────────────────────────────────

/** Whole days since a date, or null when there is none (or it is not a date). */
export function daysSince(
  date: string | null | undefined,
  now: number = Date.now()
): number | null {
  if (!date) return null
  const time = new Date(date).getTime()
  return Number.isNaN(time) ? null : Math.floor((now - time) / DAY_MS)
}

export function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .join('')
    .toUpperCase()
    .slice(0, 2)
}

// ── The big message at the top ───────────────────────────────────────────────

export type HeroState =
  /** someone is waiting for an answer: that comes before everything else */
  | { kind: 'urgent'; count: number; first: AttentionItem }
  /** a new organization: the next thing to do */
  | { kind: 'setup'; done: number; total: number; next: GettingStartedStep }
  /** smaller things worth a look */
  | { kind: 'attention'; count: number; first: AttentionItem }
  /** nothing needs anyone */
  | { kind: 'calm'; connected: number; activeThisWeek: number }

/**
 * One sentence of "what now?" for the top of the page. People waiting for an answer come
 * first; then a new organization's next step; then gentler reminders; otherwise all is well.
 */
export function heroState(input: {
  start: GettingStarted
  attention: AttentionItem[]
  children: ChildCounts
}): HeroState {
  const { start, attention, children } = input
  const urgent = attention.filter((item) => item.severity === 'alert')
  if (urgent.length > 0) return { kind: 'urgent', count: attention.length, first: urgent[0] }
  const next = start.steps.find((step) => !step.done)
  if (!start.complete && next) {
    return { kind: 'setup', done: start.done, total: start.total, next }
  }
  if (attention.length > 0) {
    return { kind: 'attention', count: attention.length, first: attention[0] }
  }
  return { kind: 'calm', connected: children.connected, activeThisWeek: children.activeThisWeek }
}

// ── Today's appointments ─────────────────────────────────────────────────────

export interface BookingFacts {
  id: string
  date: string
  startTime: string
  endTime: string
  status: string
  childId?: string | null
}

/** A day as YYYY-MM-DD in the viewer's own time. */
export function localDay(now: Date = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

/** Today's appointments that are still on: waiting for a yes, or confirmed, in time order. */
export function todaysBookings<T extends BookingFacts>(bookings: T[], today: string): T[] {
  return bookings
    .filter((b) => b.date === today && (b.status === 'pending' || b.status === 'confirmed'))
    .sort((a, b) => a.startTime.localeCompare(b.startTime))
}
