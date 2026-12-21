import { describe, expect, it } from 'vitest'

import { computePeople, type PeopleExtras } from '../people.js'
import type { MetricsInputs, MetricsOrg, MetricsUser } from '../metrics.js'
import { buildPeopleWorkbook, countryLabel } from '../peopleReport.js'
import { read, utils } from 'xlsx'

// Wednesday 2026-12-09, 12:00 in Bishkek
const NOW = new Date('2026-12-09T06:00:00Z')
const at = (iso: string) => new Date(iso)

const user = (uid: string, extra: Partial<MetricsUser> = {}): MetricsUser => ({
  uid,
  email: `${uid}@mail.kg`,
  createdAt: at('2026-11-20T06:00:00Z'),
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
  createdAt: at('2026-11-01T06:00:00Z'),
  memberUids: [],
  realChildren: 0,
  parentUids: [],
  invitesSent: 0,
  paid: false,
  ...extra,
})
const inputs = (over: Partial<MetricsInputs> = {}): MetricsInputs => ({
  users: [],
  orgs: [],
  activity: [],
  testConfig: { orgIds: [], emails: [] },
  ...over,
})
const extras = (over: Partial<PeopleExtras> = {}): PeopleExtras => ({
  clients: new Map(),
  orgProfiles: new Map(),
  ...over,
})
const seen = (country: string | null, platform: 'ios' | 'android' | 'web' | null = 'ios') => ({
  country,
  platform,
  countries: country ? [country] : [],
  platforms: platform ? [platform] : [],
})
const profile = (over = {}) => ({
  country: null,
  city: null,
  planId: null,
  billingStatus: null,
  createdByUid: null,
  ...over,
})

describe('who is who, by account', () => {
  it('tells the role, where they are, which centre they belong to and when they came', () => {
    const report = computePeople(
      inputs({
        users: [user('owner', { staff: true }), user('mum', { hasChild: true })],
        orgs: [org('o1', { memberUids: ['owner'], parentUids: ['mum'], realChildren: 1 })],
      }),
      extras({ clients: new Map([['mum', seen('KG', 'android')]]) }),
      NOW
    )

    const mum = report.people.find((p) => p.uid === 'mum')!
    expect(mum).toMatchObject({
      role: 'parent',
      country: 'KG',
      platform: 'android',
      hasChild: true,
      orgs: [{ id: 'o1', name: 'Центр o1' }],
      test: null,
    })
    expect(report.people.find((p) => p.uid === 'owner')?.role).toBe('staff')
  })

  it('shows a country as not known yet rather than guessing', () => {
    const report = computePeople(inputs({ users: [user('a')] }), extras(), NOW)
    expect(report.people[0]).toMatchObject({ country: null, platform: null, countries: [] })
    expect(report.summary.countryUnknown).toBe(1)
    expect(report.summary.byCountry).toEqual([
      { country: 'unknown', accounts: 1, parents: 1, staff: 0, active30: 0 },
    ])
  })

  it('counts by country, biggest first, the unknown last, parents and staff apart', () => {
    const report = computePeople(
      inputs({
        users: [user('p1'), user('p2'), user('p3'), user('s1', { staff: true }), user('n1')],
      }),
      extras({
        clients: new Map([
          ['p1', seen('KG')],
          ['p2', seen('KG')],
          ['p3', seen('UZ')],
          ['s1', seen('KG')],
        ]),
      }),
      NOW
    )

    expect(
      report.summary.byCountry.map((c) => [c.country, c.accounts, c.parents, c.staff])
    ).toEqual([
      ['KG', 3, 2, 1],
      ['UZ', 1, 1, 0],
      ['unknown', 1, 1, 0],
    ])
  })

  it('counts a family that travels where it last opened Nuroo, and remembers the others', () => {
    const report = computePeople(
      inputs({ users: [user('p1')] }),
      extras({ clients: new Map([['p1', { ...seen('TR'), countries: ['KG', 'TR'] }]]) }),
      NOW
    )
    expect(report.people[0]).toMatchObject({ country: 'TR', countries: ['KG', 'TR'] })
  })

  it('counts by device and by how people sign in', () => {
    const report = computePeople(
      inputs({
        users: [user('a'), user('b', { provider: 'google' }), user('c', { provider: 'google' })],
      }),
      extras({
        clients: new Map([
          ['a', seen('KG', 'ios')],
          ['b', seen('KG', 'ios')],
        ]),
      }),
      NOW
    )
    expect(report.summary.byPlatform).toEqual([
      { platform: 'ios', accounts: 2 },
      { platform: 'unknown', accounts: 1 },
    ])
    expect(report.summary.byProvider[0]).toEqual({ provider: 'google', accounts: 2 })
  })

  it('is active when it opened or did something useful in the last 30 days', () => {
    const report = computePeople(
      inputs({
        users: [
          user('a'),
          user('b'),
          user('c'),
          user('d', { lastActiveAt: at('2026-12-01T06:00:00Z') }),
        ],
        activity: [
          { uid: 'a', day: '2026-12-05', useful: true },
          { uid: 'b', day: '2026-12-06', useful: false },
          { uid: 'c', day: '2026-10-01', useful: true },
        ],
      }),
      extras(),
      NOW
    )
    const by = Object.fromEntries(report.people.map((p) => [p.uid, p]))
    expect([by.a.active30, by.a.useful30]).toEqual([true, true])
    expect([by.b.active30, by.b.useful30]).toEqual([true, false])
    expect([by.c.active30, by.c.useful30]).toEqual([false, false])
    expect(by.d.active30).toBe(true)
  })

  it('keeps test accounts in the table, marked, and out of every number', () => {
    const report = computePeople(
      inputs({
        users: [
          user('real'),
          user('team', { email: 'me@usenuroo.com' }),
          user('bad', { blocked: true }),
        ],
      }),
      extras({ clients: new Map([['team', seen('KG')]]) }),
      NOW
    )
    expect(report.people).toHaveLength(3)
    expect(report.people.find((p) => p.uid === 'team')?.test).toBe('domain')
    expect(report.people.find((p) => p.uid === 'bad')?.test).toBe('blocked')
    expect(report.summary.accounts).toMatchObject({ total: 1, test: 2 })
    expect(report.summary.byCountry.map((c) => c.country)).toEqual(['unknown'])
  })
})

describe('who is who, by organization', () => {
  it('puts each one at its stage, as the funnels do', () => {
    const report = computePeople(
      inputs({
        users: [user('owner', { staff: true }), user('mum')],
        orgs: [
          org('imported', { status: 'unclaimed', hasOwner: false }),
          org('waiting', { status: 'pending_verification' }),
          org('confirmed'),
          org('onboarding', { realChildren: 2 }),
          org('activated', { memberUids: ['owner'], realChildren: 1, parentUids: ['mum'] }),
        ],
      }),
      extras(),
      NOW
    )
    const stage = Object.fromEntries(report.orgs.map((o) => [o.id, o.stage]))
    expect(stage).toEqual({
      imported: 'imported',
      waiting: 'awaiting_claim',
      confirmed: 'confirmed',
      onboarding: 'onboarding',
      activated: 'activated',
    })
    expect(report.summary.byStage.map((s) => s.orgs)).toEqual([1, 1, 1, 1, 1])
  })

  it('does not call it activated when the only parent is a test account', () => {
    const report = computePeople(
      inputs({
        users: [user('t', { email: 'x@usenuroo.com' })],
        orgs: [org('o1', { realChildren: 1, parentUids: ['t'], memberUids: ['m'] })],
      }),
      extras(),
      NOW
    )
    expect(report.orgs[0].stage).toBe('onboarding')
  })

  it('shows what the centre wrote about itself, who owns it, and how lively it is', () => {
    const report = computePeople(
      inputs({
        users: [
          user('owner', {
            staff: true,
            email: 'dir@alfa.kg',
            lastActiveAt: at('2026-12-08T06:00:00Z'),
          }),
          user('mum', { lastActiveAt: at('2026-12-02T06:00:00Z') }),
        ],
        orgs: [
          org('o1', {
            memberUids: ['owner'],
            parentUids: ['mum'],
            realChildren: 3,
            invitesSent: 4,
            paid: true,
          }),
        ],
      }),
      extras({
        orgProfiles: new Map([
          [
            'o1',
            profile({
              country: ' Кыргызстан ',
              city: 'Бишкек',
              planId: 'nuroo_business',
              createdByUid: 'owner',
            }),
          ],
        ]),
      }),
      NOW
    )
    expect(report.orgs[0]).toMatchObject({
      country: 'Кыргызстан',
      city: 'Бишкек',
      ownerEmail: 'dir@alfa.kg',
      planId: 'nuroo_business',
      paid: true,
      members: 1,
      parents: 1,
      children: 3,
      invitesSent: 4,
      lastActiveAt: '2026-12-08T06:00:00.000Z',
    })
  })

  it('counts the same country written in different ways once, and the missing ones apart', () => {
    const report = computePeople(
      inputs({ orgs: [org('a'), org('b'), org('c'), org('d')] }),
      extras({
        orgProfiles: new Map([
          ['a', profile({ country: 'Кыргызстан' })],
          ['b', profile({ country: 'кыргызстан ' })],
          ['c', profile({ country: 'Казахстан' })],
        ]),
      }),
      NOW
    )
    expect(report.summary.orgsByCountry.map((c) => [c.country, c.orgs])).toEqual([
      ['Кыргызстан', 2],
      ['Казахстан', 1],
      ['unknown', 1],
    ])
  })

  it('keeps test organizations in the table and out of the numbers', () => {
    const report = computePeople(
      inputs({ orgs: [org('real'), org('demo', { name: 'Демо центр' })] }),
      extras(),
      NOW
    )
    expect(report.orgs.find((o) => o.id === 'demo')?.test).toBe('name')
    expect(report.summary.orgs).toMatchObject({ total: 1, test: 1 })
  })
})

describe('the workbook', () => {
  it('has the sheets the founder reads, with numbers as numbers and no formulas from user text', () => {
    const report = computePeople(
      inputs({
        users: [user('a', { email: '=HYPERLINK("http://x")@mail.kg' }), user('b')],
        orgs: [org('o1', { name: '=SUM(1)' })],
      }),
      extras({ clients: new Map([['a', seen('KG', 'web')]]) }),
      NOW
    )

    const wb = read(buildPeopleWorkbook(report), { type: 'buffer' })

    expect(wb.SheetNames).toEqual([
      'Сводка',
      'Страны',
      'Страны организаций',
      'Устройства и вход',
      'Люди',
      'Организации',
    ])
    const people = utils.sheet_to_json<Record<string, unknown>>(wb.Sheets['Люди'])
    expect(people).toHaveLength(2)
    expect(people.some((r) => String(r['Почта']).startsWith("'="))).toBe(true)
    const countries = utils.sheet_to_json<Record<string, unknown>>(wb.Sheets['Страны'])
    expect(countries[0]).toMatchObject({ Страна: 'Кыргызстан (KG)', Аккаунтов: 1 })
    const orgs = utils.sheet_to_json<Record<string, unknown>>(wb.Sheets['Организации'])
    expect(String(orgs[0]['Название'])).toBe("'=SUM(1)")
  })

  it('names countries in words, and says plainly when it does not know', () => {
    expect(countryLabel('KG')).toBe('Кыргызстан (KG)')
    expect(countryLabel('FR')).toBe('FR')
    expect(countryLabel(null)).toBe('не определена')
    expect(countryLabel('unknown')).toBe('не определена')
  })
})
