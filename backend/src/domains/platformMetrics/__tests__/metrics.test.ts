import { describe, expect, it, vi } from 'vitest'

import { addMonths, dayOf, monthsFrom, parseRange, previousRange, weekOf } from '../days.js'
import { forgetRecordedActivity, recordDailyActive, recordUsefulAction } from '../activity.js'
import {
  activitySince,
  computeMetrics,
  type MetricsInputs,
  type MetricsOrg,
  type MetricsUser,
} from '../metrics.js'
import { isPaidOrg } from '../metricsLoader.js'

// Wednesday 2026-12-09, 12:00 in Bishkek
const NOW = new Date('2026-12-09T06:00:00Z')
const RANGE = { from: '2026-12-01', to: '2026-12-09' }

const at = (iso: string) => new Date(iso)
const user = (uid: string, created: string, extra: Partial<MetricsUser> = {}): MetricsUser => ({
  uid,
  email: `${uid}@mail.kg`,
  createdAt: at(created),
  lastActiveAt: null,
  provider: 'password',
  staff: false,
  admin: false,
  demo: false,
  blocked: false,
  hasChild: false,
  ...extra,
})
const org = (id: string, extra: Partial<MetricsOrg> = {}): MetricsOrg => ({
  id,
  name: `Центр ${id}`,
  status: null,
  hasOwner: true,
  createdAt: null,
  memberUids: [],
  realChildren: 0,
  parentUids: [],
  invitesSent: 0,
  paid: false,
  ...extra,
})
const did = (uid: string, day: string) => ({ uid, day, useful: true })
const inputs = (over: Partial<MetricsInputs> = {}): MetricsInputs => ({
  users: [],
  orgs: [],
  activity: [],
  testConfig: { orgIds: [], emails: [] },
  ...over,
})

describe('days', () => {
  it('counts a day in Bishkek time', () => {
    // 20:00 UTC is already the next morning in Bishkek
    expect(dayOf(at('2026-11-30T20:00:00Z'))).toBe('2026-12-01')
    expect(dayOf(at('2026-11-30T17:59:00Z'))).toBe('2026-11-30')
  })

  it('finds the Monday of a week, across a month boundary', () => {
    expect(weekOf('2026-12-09')).toBe('2026-12-07')
    expect(weekOf('2026-12-06')).toBe('2026-11-30')
    expect(weekOf('2026-12-07')).toBe('2026-12-07')
  })

  it('walks months across a year boundary', () => {
    expect(addMonths('2026-11', 3)).toBe('2027-02')
    expect(addMonths('2027-01', -1)).toBe('2026-12')
    expect(monthsFrom('2026-11', '2027-01')).toEqual(['2026-11', '2026-12', '2027-01'])
  })

  it('compares with the period of the same length just before', () => {
    expect(previousRange(RANGE)).toEqual({ from: '2026-11-22', to: '2026-11-30' })
  })

  it('defaults to the last 30 days and refuses bad ranges', () => {
    expect(parseRange(undefined, undefined, '2026-12-09')).toEqual({
      ok: true,
      range: { from: '2026-11-10', to: '2026-12-09' },
    })
    expect(parseRange('2026-12-01', undefined, '2026-12-09').ok).toBe(false)
    expect(parseRange('2026-02-30', '2026-03-01', '2026-12-09').ok).toBe(false)
    expect(parseRange('2026-12-09', '2026-12-01', '2026-12-09').ok).toBe(false)
    expect(parseRange('2020-01-01', '2026-12-01', '2026-12-09').ok).toBe(false)
  })
})

describe('computeMetrics', () => {
  it('splits sign-ups into parents and staff, by day and by sign-in method', () => {
    const report = computeMetrics(
      inputs({
        users: [
          user('p1', '2026-12-02T05:00:00Z', { provider: 'google' }),
          user('p2', '2026-12-02T06:00:00Z', { provider: 'apple' }),
          user('s1', '2026-12-03T06:00:00Z', { staff: true }),
          user('old', '2026-11-25T06:00:00Z'),
          user('older', '2026-10-01T06:00:00Z'),
        ],
      }),
      RANGE,
      NOW
    )

    expect(report.signups).toMatchObject({ total: 3, parents: 2, staff: 1, previousTotal: 1 })
    expect(report.signups.growthPct).toBe(200)
    expect(report.signups.byProvider).toMatchObject({ google: 1, apple: 1, password: 1 })
    expect(report.byDay).toHaveLength(9)
    expect(report.byDay.find((d) => d.day === '2026-12-02')).toMatchObject({ parents: 2, staff: 0 })
    expect(report.byDay.find((d) => d.day === '2026-12-03')).toMatchObject({ parents: 0, staff: 1 })
    expect(report.totals).toMatchObject({ users: 5, parents: 4, staff: 1 })
  })

  it('has no growth figure when the previous period had nothing', () => {
    const report = computeMetrics(
      inputs({ users: [user('p1', '2026-12-02T06:00:00Z')] }),
      RANGE,
      NOW
    )
    expect(report.signups.growthPct).toBeNull()
  })

  it('counts who opened the app lately from the last session refresh', () => {
    const report = computeMetrics(
      inputs({
        users: [
          user('a', '2026-01-01T00:00:00Z', { lastActiveAt: at('2026-12-09T02:00:00Z') }),
          user('b', '2026-01-01T00:00:00Z', { lastActiveAt: at('2026-12-05T02:00:00Z') }),
          user('c', '2026-01-01T00:00:00Z', { lastActiveAt: at('2026-11-20T02:00:00Z') }),
          user('d', '2026-01-01T00:00:00Z', { lastActiveAt: at('2026-09-01T02:00:00Z') }),
          user('e', '2026-01-01T00:00:00Z'),
        ],
      }),
      RANGE,
      NOW
    )
    expect(report.openedNow).toEqual({ dau: 1, wau: 2, mau: 3 })
    // opening the app is not a useful action
    expect(report.activeNow).toEqual({ dau: 0, wau: 0, mau: 0, stickinessPct: null })
  })

  it('counts distinct active parents and averages only the days already past', () => {
    const report = computeMetrics(
      inputs({
        users: ['a', 'b', 'c'].map((uid) => user(uid, '2026-01-01T00:00:00Z')),
        activity: [
          did('a', '2026-12-01'),
          did('a', '2026-12-02'),
          did('b', '2026-12-02'),
          did('b', '2026-12-02'), // the same day twice counts once
          did('c', '2026-11-28'),
        ],
      }),
      { from: '2026-12-01', to: '2026-12-31' },
      NOW
    )
    expect(report.activeParents).toMatchObject({ count: 2, previous: 1, growthPct: 100 })
    expect(report.byDay.find((d) => d.day === '2026-12-02')?.activeParents).toBe(2)
    // 3 parent-days over the 9 days up to today
    expect(report.activeParents.avgDaily).toBe(0.3)
  })

  it('builds twelve weeks ending with the week of the last day, with growth', () => {
    const report = computeMetrics(
      inputs({
        users: [
          user('a', '2026-11-30T06:00:00Z'),
          user('b', '2026-12-08T06:00:00Z'),
          user('c', '2026-12-09T06:00:00Z'),
        ],
        orgs: [org('o1', { createdAt: at('2026-12-08T06:00:00Z'), paid: true })],
      }),
      RANGE,
      NOW
    )
    expect(report.weekly).toHaveLength(12)
    const [prev, last] = report.weekly.slice(-2)
    expect(prev).toMatchObject({ week: '2026-11-30', signups: 1 })
    expect(last).toMatchObject({ week: '2026-12-07', signups: 2, newOrgs: 1, signupGrowthPct: 100 })
    expect(report.totals.paidOrgs).toBe(1)
    expect(report.newOrgs).toMatchObject({ count: 1, previous: 0 })
  })

  it('follows each sign-up week of parents through the weeks after, leaving the future empty', () => {
    const report = computeMetrics(
      inputs({
        users: [
          user('a', '2026-11-23T06:00:00Z'),
          user('b', '2026-11-24T06:00:00Z'),
          user('s', '2026-11-24T06:00:00Z', { staff: true }),
        ],
        activity: [
          did('a', '2026-11-23'),
          did('b', '2026-11-25'),
          did('a', '2026-12-01'),
          did('a', '2026-12-08'),
          did('s', '2026-12-08'),
        ],
      }),
      RANGE,
      NOW
    )
    expect(report.retention).toHaveLength(8)
    const cohort = report.retention.find((c) => c.week === '2026-11-23')
    expect(cohort?.size).toBe(2) // staff are not in it
    expect(cohort?.weeks.slice(0, 4)).toEqual([100, 50, 50, null])
    const empty = report.retention.find((c) => c.week === '2026-11-30')
    expect(empty).toMatchObject({ size: 0 })
    expect(empty?.weeks.every((w) => w === null)).toBe(true)
  })
})

describe('isPaidOrg', () => {
  it('counts a live subscription that has not run out', () => {
    expect(isPaidOrg({ status: 'active', currentPeriodEnd: at('2027-01-01') }, NOW)).toBe(true)
    expect(isPaidOrg({ status: 'manual_active' }, NOW)).toBe(true)
    expect(isPaidOrg({ status: 'manual_active', currentPeriodEnd: at('2026-12-01') }, NOW)).toBe(
      false
    )
    expect(isPaidOrg({ status: 'trialing' }, NOW)).toBe(false)
    expect(isPaidOrg({ status: 'past_due' }, NOW)).toBe(false)
    expect(isPaidOrg(undefined, NOW)).toBe(false)
  })
})

describe('activity of parents and staff', () => {
  it('counts parents and staff apart, on the day and over the range', () => {
    const report = computeMetrics(
      inputs({
        users: [
          user('p', '2026-01-01T00:00:00Z'),
          user('s', '2026-01-01T00:00:00Z', { staff: true }),
        ],
        activity: [did('p', '2026-12-02'), did('s', '2026-12-02'), did('s', '2026-12-03')],
      }),
      RANGE,
      NOW
    )
    expect(report.byDay.find((d) => d.day === '2026-12-02')).toMatchObject({
      activeParents: 1,
      activeStaff: 1,
    })
    expect(report.activeParents.count).toBe(1)
    expect(report.activeStaff).toMatchObject({ count: 1, previous: 0 })
    expect(report.weekly.at(-2)).toMatchObject({ activeParents: 1, activeStaff: 1 })
  })

  it('counts only useful actions as active, today, this week and this month', () => {
    const report = computeMetrics(
      inputs({
        users: ['a', 'b', 'c'].map((uid) => user(uid, '2026-01-01T00:00:00Z')),
        activity: [
          did('a', '2026-12-09'),
          did('b', '2026-12-04'),
          did('c', '2026-11-15'),
          { uid: 'c', day: '2026-12-09', useful: false }, // only opened the app
        ],
      }),
      RANGE,
      NOW
    )
    expect(report.activeNow).toEqual({ dau: 1, wau: 2, mau: 3, stickinessPct: 33 })
  })

  it('leaves test accounts and test organizations out of every number', () => {
    const report = computeMetrics(
      inputs({
        users: [
          user('p', '2026-12-02T06:00:00Z'),
          user('team', '2026-12-02T06:00:00Z', { email: 'ops@usenuroo.com', staff: true }),
          user('demo', '2026-12-02T06:00:00Z', { demo: true }),
          user('boss', '2026-12-02T06:00:00Z', { admin: true }),
        ],
        orgs: [
          org('real', { createdAt: at('2026-12-03T06:00:00Z'), paid: true, realChildren: 4 }),
          org('mine', { createdAt: at('2026-12-03T06:00:00Z'), memberUids: ['team'], paid: true }),
          org('card', { status: 'unclaimed', hasOwner: false }),
        ],
        activity: [did('p', '2026-12-09'), did('team', '2026-12-09'), did('demo', '2026-12-09')],
      }),
      RANGE,
      NOW
    )
    expect(report.totals).toMatchObject({
      users: 1,
      parents: 1,
      staff: 0,
      orgs: 1,
      paidOrgs: 1,
      childrenInOrgs: 4,
    })
    expect(report.signups.total).toBe(1)
    expect(report.newOrgs.count).toBe(1)
    expect(report.activeNow.dau).toBe(1)
    expect(report.segments.testAccounts.map((a) => a.reason).sort()).toEqual([
      'admin',
      'demo',
      'domain',
    ])
    expect(report.segments.testOrgs).toEqual([
      { id: 'mine', name: 'Центр mine', reason: 'team_only' },
    ])
  })

  it('reads activity far enough back for the weeks, the cohorts and the previous period', () => {
    // twelve weeks ending with the week of 2026-12-09 start on 2026-09-21
    expect(activitySince(RANGE, '2026-12-09')).toBe('2026-09-21')
    expect(activitySince({ from: '2026-01-01', to: '2026-12-31' }, '2026-12-09')).toBe('2025-01-01')
    // an old range still reads the last 30 days for the "active now" figures
    expect(activitySince({ from: '2025-01-01', to: '2025-01-07' }, '2026-12-09')).toBe('2024-10-21')
  })
})

describe('recordDailyActive', () => {
  const fakeDb = () => {
    const set = vi.fn().mockResolvedValue(undefined)
    const doc = vi.fn((_path: string) => ({ set }))
    return { db: { doc } as never, doc, set }
  }

  it('writes one document per account and Bishkek day, once per day', () => {
    forgetRecordedActivity()
    const { db, doc, set } = fakeDb()
    recordDailyActive(db, 'u1', at('2026-12-08T20:00:00Z'))
    recordDailyActive(db, 'u1', at('2026-12-09T05:00:00Z'))
    recordDailyActive(db, 'u1', at('2026-12-09T19:00:00Z'))
    expect(doc.mock.calls.map((c) => c[0])).toEqual([
      'userActivityDays/2026-12-09_u1',
      'userActivityDays/2026-12-10_u1',
    ])
    expect(set).toHaveBeenCalledWith(expect.objectContaining({ uid: 'u1', day: '2026-12-09' }), {
      merge: true,
    })
  })

  it('never throws, and tries again after a failed write', async () => {
    forgetRecordedActivity()
    const set = vi.fn().mockRejectedValueOnce(new Error('down')).mockResolvedValue(undefined)
    const db = { doc: () => ({ set }) } as never
    recordDailyActive(db, 'u2', NOW)
    await new Promise((r) => setTimeout(r, 0))
    recordDailyActive(db, 'u2', NOW)
    expect(set).toHaveBeenCalledTimes(2)

    const broken = {
      doc: () => {
        throw new Error('no db')
      },
    } as never
    expect(() => recordDailyActive(broken, 'u3', NOW)).not.toThrow()
  })
})

describe('recordUsefulAction', () => {
  it('marks the day useful, adds each kind once and keeps the open mark apart', () => {
    forgetRecordedActivity()
    const set = vi.fn().mockResolvedValue(undefined)
    const doc = vi.fn((_path: string) => ({ set }))
    const db = { doc } as never
    recordDailyActive(db, 'u1', NOW)
    recordUsefulAction(db, 'u1', 'post', NOW)
    recordUsefulAction(db, 'u1', 'post', NOW)
    recordUsefulAction(db, 'u1', 'attendance', NOW)
    expect(set).toHaveBeenCalledTimes(3)
    expect(new Set(doc.mock.calls.map((c) => c[0]))).toEqual(
      new Set(['userActivityDays/2026-12-09_u1'])
    )
    expect(set.mock.calls[0][0]).toMatchObject({ opened: true })
    expect(set.mock.calls[0][0]).not.toHaveProperty('useful')
    expect(set.mock.calls[1][0]).toMatchObject({ uid: 'u1', day: '2026-12-09', useful: true })
  })
})
