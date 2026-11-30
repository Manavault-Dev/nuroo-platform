import { describe, it, expect } from 'vitest'
import {
  attentionItems,
  countChildren,
  daysSince,
  initialsOf,
  gettingStarted,
  heroState,
  localDay,
  quickActions,
  todaysBookings,
  statTiles,
  type ChildCounts,
} from '@/lib/b2b/dashboardRules'

const NOW = new Date('2026-11-30T12:00:00Z').getTime()
const ago = (days: number) => new Date(NOW - days * 86_400_000).toISOString()
const child = (over: Partial<Parameters<typeof countChildren>[0][number]> = {}) => ({
  completedTasksCount: 0,
  ...over,
})
const none: ChildCounts = {
  total: 0,
  connected: 0,
  notInvited: 0,
  waitingActivation: 0,
  activeThisWeek: 0,
  inactive14: 0,
  tasksDone: 0,
}

describe('countChildren', () => {
  it('is all zeros for an organization without children', () => {
    expect(countChildren([], NOW)).toEqual(none)
  })

  it('tells children whose parent is connected from those still to be invited', () => {
    const counts = countChildren(
      [child({ parentId: 'p1' }), child({ parentId: 'p2' }), child({ parentId: null }), child()],
      NOW
    )
    expect(counts).toMatchObject({ total: 4, connected: 2, notInvited: 2 })
  })

  it('a connected family that never started is waiting; an unconnected one is not', () => {
    const counts = countChildren(
      [child({ parentId: 'p1' }), child({ parentId: 'p2', lastActiveDate: ago(1) }), child()],
      NOW
    )
    expect(counts.waitingActivation).toBe(1)
  })

  it('counts activity within a week, and silence of more than two weeks', () => {
    const counts = countChildren(
      [
        child({ parentId: 'a', lastActiveDate: ago(0) }),
        child({ parentId: 'b', lastActiveDate: ago(7) }),
        child({ parentId: 'c', lastActiveDate: ago(10) }), // neither
        child({ parentId: 'd', lastActiveDate: ago(15) }),
        child({ parentId: 'e', lastActiveDate: ago(46) }),
      ],
      NOW
    )
    expect(counts.activeThisWeek).toBe(2)
    expect(counts.inactive14).toBe(2)
  })

  it('does not call a child silent when nobody is connected to them', () => {
    expect(countChildren([child({ lastActiveDate: ago(46) })], NOW).inactive14).toBe(0)
  })

  it('adds up finished tasks and ignores a broken date', () => {
    const counts = countChildren(
      [
        child({ parentId: 'a', completedTasksCount: 3, lastActiveDate: 'not a date' }),
        child({ parentId: 'b', completedTasksCount: 4 }),
      ],
      NOW
    )
    expect(counts.tasksDone).toBe(7)
    expect(counts.waitingActivation).toBe(2)
  })
})

describe('quickActions', () => {
  it('gives an administrator everything, with the news first and the only primary one', () => {
    const actions = quickActions('admin', 'o1')
    expect(actions.map((a) => a.id)).toEqual([
      'post',
      'child',
      'invite',
      'group',
      'course',
      'event',
    ])
    expect(actions.filter((a) => a.primary).map((a) => a.id)).toEqual(['post'])
  })

  it('does not offer a specialist to add children or events', () => {
    expect(quickActions('specialist', 'o1').map((a) => a.id)).toEqual([
      'post',
      'invite',
      'group',
      'course',
    ])
  })

  it('opens the form on the target page and keeps the organization', () => {
    const byId = Object.fromEntries(quickActions('admin', 'o1').map((a) => [a.id, a.href]))
    expect(byId.post).toBe('/b2b/news?orgId=o1&new=1')
    expect(byId.child).toBe('/b2b/children?orgId=o1&add=1')
    expect(byId.group).toBe('/b2b/groups?orgId=o1&new=1')
    expect(byId.event).toBe('/b2b/events?orgId=o1&new=1')
    expect(byId.course).toBe('/b2b/courses/new?orgId=o1')
    expect(byId.invite).toBe('/b2b/invites?orgId=o1')
  })

  it('still works without an organization id', () => {
    expect(quickActions('admin', null)[0].href).toBe('/b2b/news?new=1')
  })
})

describe('gettingStarted', () => {
  const base = { role: 'admin' as const, orgId: 'o1', children: none, postCount: 0, teamCount: 0 }

  it('starts with nothing done in a new organization', () => {
    const g = gettingStarted(base)
    expect(g.steps.map((s) => [s.id, s.done])).toEqual([
      ['children', false],
      ['invite', false],
      ['post', false],
      ['team', false],
    ])
    expect(g).toMatchObject({ done: 0, total: 4, complete: false })
  })

  it('marks each step when its thing exists', () => {
    const g = gettingStarted({
      ...base,
      children: { ...none, total: 5, connected: 1 },
      postCount: 2,
      teamCount: 3,
    })
    expect(g).toMatchObject({ done: 4, total: 4, complete: true })
  })

  it('"invite" is done by a connected family, not by merely having children', () => {
    const g = gettingStarted({ ...base, children: { ...none, total: 5, notInvited: 5 } })
    expect(g.steps.find((s) => s.id === 'invite')?.done).toBe(false)
    expect(g.steps.find((s) => s.id === 'children')?.done).toBe(true)
  })

  it('a specialist has no steps for adding children or the team', () => {
    const g = gettingStarted({ ...base, role: 'specialist' })
    expect(g.steps.map((s) => s.id)).toEqual(['invite', 'post'])
  })

  it('points each step at the page that does it', () => {
    const hrefs = Object.fromEntries(gettingStarted(base).steps.map((s) => [s.id, s.href]))
    expect(hrefs.children).toBe('/b2b/children?orgId=o1&add=1')
    expect(hrefs.post).toBe('/b2b/news?orgId=o1&new=1')
    expect(hrefs.team).toBe('/b2b/team?orgId=o1')
  })
})

describe('attentionItems', () => {
  const base = {
    orgId: 'o1',
    children: { ...none, total: 10, connected: 6, notInvited: 4 },
    joinRequests: 0,
    unreadReplies: 0,
    completionPct: null,
  }
  const ids = (input: Parameters<typeof attentionItems>[0]) =>
    attentionItems(input).map((i) => i.id)

  it('is empty when nothing needs anyone', () => {
    expect(ids({ ...base, children: { ...base.children, notInvited: 0 } })).toEqual([])
  })

  it('puts people who wait for an answer first, in a fixed order', () => {
    expect(
      ids({
        ...base,
        joinRequests: 2,
        unreadReplies: 1,
        children: { ...base.children, waitingActivation: 3, inactive14: 1 },
        completionPct: 50,
      })
    ).toEqual([
      'joinRequests',
      'unreadReplies',
      'notInvited',
      'waitingActivation',
      'inactive',
      'completion',
    ])
  })

  it('says nothing about invitations or homework while no family is connected', () => {
    const fresh = { ...none, total: 12, notInvited: 12 }
    expect(ids({ ...base, children: fresh, completionPct: 0 })).toEqual([])
    // but a parent asking to join always counts
    expect(ids({ ...base, children: fresh, joinRequests: 1 })).toEqual(['joinRequests'])
  })

  it('homework only matters below the target, and is urgent below 60%', () => {
    expect(ids({ ...base, completionPct: 80 })).not.toContain('completion')
    const mid = attentionItems({ ...base, completionPct: 70 }).find((i) => i.id === 'completion')
    const low = attentionItems({ ...base, completionPct: 40 }).find((i) => i.id === 'completion')
    expect(mid).toMatchObject({ count: 70, severity: 'info' })
    expect(low).toMatchObject({ count: 40, severity: 'alert' })
  })

  it('carries the counts and the place to act', () => {
    const [first] = attentionItems({ ...base, joinRequests: 3 })
    expect(first).toEqual({
      id: 'joinRequests',
      count: 3,
      href: '/b2b/invites?orgId=o1',
      severity: 'alert',
    })
  })
})

describe('statTiles', () => {
  it('shows no zeros before anything exists: the tile waits for data', () => {
    const tiles = statTiles({ role: 'admin', children: none, teamCount: 0 })
    expect(tiles.map((t) => [t.id, t.value])).toEqual([
      ['specialists', null],
      ['children', null],
      ['connected', null],
      ['active', null],
    ])
  })

  it('shows real numbers, including a real zero for "active" once families are connected', () => {
    const tiles = statTiles({
      role: 'admin',
      children: { ...none, total: 12, connected: 5, activeThisWeek: 0 },
      teamCount: 7,
    })
    expect(tiles.map((t) => [t.id, t.value])).toEqual([
      ['specialists', 7],
      ['children', 12],
      ['connected', 5],
      ['active', 0],
    ])
  })

  it('a specialist has no team tile', () => {
    expect(
      statTiles({ role: 'specialist', children: none, teamCount: 0 }).map((t) => t.id)
    ).toEqual(['children', 'connected', 'active'])
  })
})

describe('list helpers', () => {
  it('counts whole days, and says nothing for a missing or broken date', () => {
    expect(daysSince(ago(3), NOW)).toBe(3)
    expect(daysSince(ago(0), NOW)).toBe(0)
    expect(daysSince(null, NOW)).toBeNull()
    expect(daysSince(undefined, NOW)).toBeNull()
    expect(daysSince('nope', NOW)).toBeNull()
  })

  it('makes up to two initials', () => {
    expect(initialsOf('Каримов Идрис')).toBe('КИ')
    expect(initialsOf('Айя')).toBe('А')
    expect(initialsOf('  anna   maria  lee ')).toBe('AM')
    expect(initialsOf('')).toBe('')
  })
})

describe('heroState', () => {
  const step = (id: 'children' | 'invite', done: boolean) => ({ id, done, href: `/b2b/${id}` })
  const start = (done: boolean[]) => {
    const steps = done.map((d, i) => step(i === 0 ? 'children' : 'invite', d))
    const n = steps.filter((s) => s.done).length
    return { steps, done: n, total: steps.length, complete: n === steps.length }
  }
  const alert = {
    id: 'joinRequests' as const,
    count: 2,
    href: '/b2b/invites',
    severity: 'alert' as const,
  }
  const info = {
    id: 'notInvited' as const,
    count: 3,
    href: '/b2b/invites',
    severity: 'info' as const,
  }
  const counts = { ...none, connected: 7, activeThisWeek: 4 }

  it('puts people waiting for an answer before anything else, even in a new organization', () => {
    expect(
      heroState({ start: start([false, false]), attention: [info, alert], children: none })
    ).toEqual({
      kind: 'urgent',
      count: 2,
      first: alert,
    })
  })

  it('shows a new organization its next step', () => {
    const state = heroState({ start: start([true, false]), attention: [], children: none })
    expect(state).toMatchObject({ kind: 'setup', done: 1, total: 2, next: { id: 'invite' } })
  })

  it('gentler reminders come after setup, and before calm', () => {
    expect(
      heroState({ start: start([true, true]), attention: [info], children: counts })
    ).toMatchObject({
      kind: 'attention',
      count: 1,
      first: info,
    })
    expect(
      heroState({ start: start([false, false]), attention: [info], children: none }).kind
    ).toBe('setup')
  })

  it('is calm when all is done and nobody waits', () => {
    expect(heroState({ start: start([true, true]), attention: [], children: counts })).toEqual({
      kind: 'calm',
      connected: 7,
      activeThisWeek: 4,
    })
  })
})

describe('today', () => {
  const b = (id: string, startTime: string, status = 'confirmed', date = '2026-11-30') => ({
    id,
    date,
    startTime,
    endTime: '23:59',
    status,
  })

  it('writes a day the way the bookings do', () => {
    expect(localDay(new Date(2026, 10, 3, 9, 0))).toBe('2026-11-03')
    expect(localDay(new Date(2026, 11, 31, 23, 59))).toBe('2026-12-31')
  })

  it("keeps today's appointments that are still on, in time order", () => {
    const list = todaysBookings(
      [
        b('late', '15:00'),
        b('done', '09:00', 'completed'),
        b('cancelled', '10:00', 'cancelled'),
        b('tomorrow', '08:00', 'confirmed', '2026-12-01'),
        b('waiting', '11:30', 'pending'),
        b('early', '10:15'),
        b('missed', '12:00', 'no_show'),
      ],
      '2026-11-30'
    )
    expect(list.map((x) => x.id)).toEqual(['early', 'waiting', 'late'])
  })

  it('is empty when nothing is on', () => {
    expect(todaysBookings([], '2026-11-30')).toEqual([])
  })
})
