import { describe, expect, it } from 'vitest'

import {
  NO_ORG_FILTER,
  NO_PEOPLE_FILTER,
  countryChoices,
  countryName,
  filterOrgs,
  filterPeople,
} from '@/lib/b2b/adminPeople'
import type { OrgRow, PersonRow } from '@/components/b2b/admin/peopleTypes'

const person = (over: Partial<PersonRow> = {}): PersonRow => ({
  uid: 'u1',
  email: 'mum@mail.kg',
  provider: 'password',
  role: 'parent',
  createdAt: null,
  lastActiveAt: null,
  orgs: [],
  country: null,
  countries: [],
  platform: null,
  platforms: [],
  hasChild: false,
  active30: false,
  useful30: false,
  blocked: false,
  test: null,
  ...over,
})
const org = (over: Partial<OrgRow> = {}): OrgRow => ({
  id: 'o1',
  name: 'Альфа',
  country: null,
  city: null,
  stage: 'confirmed',
  paid: false,
  planId: null,
  billingStatus: null,
  createdAt: null,
  ownerEmail: null,
  members: 0,
  parents: 0,
  children: 0,
  invitesSent: 0,
  lastActiveAt: null,
  test: null,
  ...over,
})

describe('country names', () => {
  it('are in Russian, and honest when there is nothing to name', () => {
    expect(countryName('KG')).toBe('Кыргызстан')
    expect(countryName(null)).toBe('Не определена')
    expect(countryName('unknown')).toBe('Не определена')
  })
})

describe('finding people', () => {
  const rows = [
    person({ uid: 'a', email: 'aida@mail.kg', country: 'KG', platform: 'ios', active30: true }),
    person({
      uid: 'b',
      email: 'bek@mail.kg',
      role: 'staff',
      country: 'UZ',
      orgs: [{ id: 'o1', name: 'Солнышко' }],
    }),
    person({ uid: 'c', email: 'team@usenuroo.com', test: 'domain', country: 'KG' }),
  ]

  it('leaves out test accounts unless asked', () => {
    expect(filterPeople(rows, NO_PEOPLE_FILTER).map((p) => p.uid)).toEqual(['a', 'b'])
    expect(filterPeople(rows, { ...NO_PEOPLE_FILTER, showTest: true })).toHaveLength(3)
  })

  it('searches by email, or by the name of their centre, ignoring case', () => {
    expect(filterPeople(rows, { ...NO_PEOPLE_FILTER, query: ' AIDA' }).map((p) => p.uid)).toEqual([
      'a',
    ])
    expect(
      filterPeople(rows, { ...NO_PEOPLE_FILTER, query: 'солнышко' }).map((p) => p.uid)
    ).toEqual(['b'])
  })

  it('filters by role, country, device and activity, together', () => {
    expect(filterPeople(rows, { ...NO_PEOPLE_FILTER, role: 'staff' }).map((p) => p.uid)).toEqual([
      'b',
    ])
    expect(filterPeople(rows, { ...NO_PEOPLE_FILTER, country: 'KG' }).map((p) => p.uid)).toEqual([
      'a',
    ])
    expect(
      filterPeople(rows, { ...NO_PEOPLE_FILTER, platform: 'unknown' }).map((p) => p.uid)
    ).toEqual(['b'])
    expect(filterPeople(rows, { ...NO_PEOPLE_FILTER, activeOnly: true }).map((p) => p.uid)).toEqual(
      ['a']
    )
    expect(filterPeople(rows, { ...NO_PEOPLE_FILTER, country: 'KG', role: 'staff' })).toEqual([])
  })

  it('finds those whose country is not known yet', () => {
    const none = [person({ uid: 'x' }), person({ uid: 'y', country: 'KG' })]
    expect(
      filterPeople(none, { ...NO_PEOPLE_FILTER, country: 'unknown' }).map((p) => p.uid)
    ).toEqual(['x'])
  })
})

describe('finding organizations', () => {
  const rows = [
    org({
      id: 'a',
      name: 'Альфа',
      country: 'Кыргызстан',
      city: 'Бишкек',
      paid: true,
      stage: 'activated',
    }),
    org({ id: 'b', name: 'Бета', country: ' кыргызстан', ownerEmail: 'dir@beta.kg' }),
    org({ id: 'c', name: 'Гамма' }),
    org({ id: 'd', name: 'Тест', test: 'name' }),
  ]

  it('leaves out test organizations unless asked', () => {
    expect(filterOrgs(rows, NO_ORG_FILTER).map((o) => o.id)).toEqual(['a', 'b', 'c'])
    expect(filterOrgs(rows, { ...NO_ORG_FILTER, showTest: true })).toHaveLength(4)
  })

  it('treats the same country written differently as one', () => {
    expect(filterOrgs(rows, { ...NO_ORG_FILTER, country: 'Кыргызстан' }).map((o) => o.id)).toEqual([
      'a',
      'b',
    ])
    expect(filterOrgs(rows, { ...NO_ORG_FILTER, country: 'unknown' }).map((o) => o.id)).toEqual([
      'c',
    ])
  })

  it('filters by stage and payment, and searches by name, city or owner', () => {
    expect(filterOrgs(rows, { ...NO_ORG_FILTER, stage: 'activated' }).map((o) => o.id)).toEqual([
      'a',
    ])
    expect(filterOrgs(rows, { ...NO_ORG_FILTER, payment: 'paid' }).map((o) => o.id)).toEqual(['a'])
    expect(filterOrgs(rows, { ...NO_ORG_FILTER, payment: 'free' }).map((o) => o.id)).toEqual([
      'b',
      'c',
    ])
    expect(filterOrgs(rows, { ...NO_ORG_FILTER, query: 'бишкек' }).map((o) => o.id)).toEqual(['a'])
    expect(filterOrgs(rows, { ...NO_ORG_FILTER, query: 'dir@beta' }).map((o) => o.id)).toEqual([
      'b',
    ])
  })
})

describe('the choices of a country filter', () => {
  it('lists the countries present, the biggest first, the unknown last', () => {
    expect(countryChoices(['UZ', 'KG', null, 'KG', 'KG', null, 'UZ'])).toEqual([
      { code: 'KG', count: 3 },
      { code: 'UZ', count: 2 },
      { code: 'unknown', count: 2 },
    ])
  })
})
