import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

import { PeopleView } from '@/components/b2b/admin/PeopleView'
import { OrgsTable, PeopleTable } from '@/components/b2b/admin/PeopleTables'
import type { OrgRow, PeopleReport, PersonRow } from '@/components/b2b/admin/peopleTypes'

const person = (over: Partial<PersonRow> = {}): PersonRow => ({
  uid: 'u1',
  email: 'aida@mail.kg',
  provider: 'google',
  role: 'parent',
  createdAt: '2026-11-20T06:00:00.000Z',
  lastActiveAt: '2026-12-08T06:00:00.000Z',
  orgs: [{ id: 'o1', name: 'Солнышко' }],
  country: 'KG',
  countries: ['KG'],
  platform: 'ios',
  platforms: ['ios'],
  hasChild: true,
  active30: true,
  useful30: true,
  blocked: false,
  test: null,
  ...over,
})
const org = (over: Partial<OrgRow> = {}): OrgRow => ({
  id: 'o1',
  name: 'Солнышко',
  country: 'Кыргызстан',
  city: 'Бишкек',
  stage: 'activated',
  paid: true,
  planId: 'nuroo_business',
  billingStatus: 'active',
  createdAt: '2026-11-01T06:00:00.000Z',
  ownerEmail: 'dir@sun.kg',
  members: 2,
  parents: 14,
  children: 18,
  invitesSent: 20,
  lastActiveAt: '2026-12-08T06:00:00.000Z',
  test: null,
  ...over,
})

const report = (): PeopleReport => ({
  summary: {
    generatedAt: '2026-12-09T06:00:00.000Z',
    accounts: { total: 120, parents: 100, staff: 20, active30: 64, test: 5 },
    byCountry: [
      { country: 'KG', accounts: 70, parents: 60, staff: 10, active30: 40 },
      { country: 'UZ', accounts: 5, parents: 5, staff: 0, active30: 3 },
      { country: 'unknown', accounts: 45, parents: 35, staff: 10, active30: 21 },
    ],
    byPlatform: [
      { platform: 'ios', accounts: 50 },
      { platform: 'unknown', accounts: 45 },
    ],
    byProvider: [{ provider: 'google', accounts: 80 }],
    orgs: { total: 12, paid: 3, test: 2 },
    byStage: [
      { stage: 'imported', orgs: 4 },
      { stage: 'awaiting_claim', orgs: 1 },
      { stage: 'confirmed', orgs: 3 },
      { stage: 'onboarding', orgs: 2 },
      { stage: 'activated', orgs: 2 },
    ],
    orgsByCountry: [{ country: 'Кыргызстан', orgs: 10, activated: 2, paid: 3 }],
    countryUnknown: 45,
  },
  people: [person()],
  orgs: [org()],
})

const noop = vi.fn()
const view = (over: Partial<Parameters<typeof PeopleView>[0]> = {}) =>
  renderToStaticMarkup(
    createElement(PeopleView, {
      report: report(),
      loading: false,
      error: null,
      onRefresh: noop,
      onRetry: noop,
      onDownload: noop,
      downloading: false,
      downloadError: null,
      ...over,
    })
  )

describe('the people page', () => {
  it('opens on countries and devices with the totals on top', () => {
    const html = view()
    expect(html).toContain('Люди и организации')
    expect(html).toContain('Откуда открывают Nuroo')
    expect(html).toContain('Кыргызстан')
    expect(html).toContain('Узбекистан')
    expect(html).toContain('iPhone')
    expect(html).toContain('Всё в Excel')
    for (const tab of ['Страны и устройства', 'Организации', 'Люди']) expect(html).toContain(tab)
  })

  it('says plainly that the country of older accounts is not known, with the numbers', () => {
    const html = view()
    expect(html).toContain('У 45 из 120 аккаунтов страна ещё не определена')
    expect(html).toContain('Не определена')
  })

  it('says nothing about unknown countries when all are known', () => {
    const r = report()
    r.summary.countryUnknown = 0
    expect(view({ report: r })).not.toContain('ещё не определена')
  })

  it('shows a loading mark before the data, and the error with a way to retry', () => {
    expect(view({ report: null })).toContain('Загрузка')
    const failed = view({ report: null, error: 'Не удалось загрузить данные' })
    expect(failed).toContain('Не удалось загрузить данные')
    expect(failed).toContain('Повторить')
  })

  it('does not offer the Excel file before there is data', () => {
    expect(view({ report: null })).toMatch(/disabled=""[^>]*>[^<]*<svg[^>]*>[\s\S]*Всё в Excel/)
  })
})

describe('the tables', () => {
  it('list people with where they are from, which centre, and which device', () => {
    const html = renderToStaticMarkup(createElement(PeopleTable, { rows: [person()] }))
    expect(html).toContain('aida@mail.kg')
    expect(html).toContain('Солнышко')
    expect(html).toContain('Кыргызстан')
    expect(html).toContain('iPhone')
    expect(html).toContain('Показано 1 из 1')
  })

  it('say "not seen yet" for an account with no country, rather than a made-up one', () => {
    const html = renderToStaticMarkup(
      createElement(PeopleTable, {
        rows: [person({ country: null, countries: [], platform: null, platforms: [] })],
      })
    )
    expect(html).toContain('ещё не видели')
  })

  it('hide test accounts at first', () => {
    const html = renderToStaticMarkup(
      createElement(PeopleTable, {
        rows: [person(), person({ uid: 'u2', email: 'team@usenuroo.com', test: 'domain' })],
      })
    )
    expect(html).toContain('aida@mail.kg')
    expect(html).not.toContain('team@usenuroo.com')
  })

  it('list organizations with stage, plan and the size of the centre', () => {
    const html = renderToStaticMarkup(createElement(OrgsTable, { rows: [org()] }))
    expect(html).toContain('Солнышко')
    expect(html).toContain('Кыргызстан, Бишкек')
    expect(html).toContain('Активирована')
    expect(html).toContain('платная')
    expect(html).toContain('dir@sun.kg')
  })

  it('show only the first hundred and offer the rest', () => {
    const rows = Array.from({ length: 130 }, (_, i) =>
      person({ uid: `u${i}`, email: `p${i}@mail.kg` })
    )
    const html = renderToStaticMarkup(createElement(PeopleTable, { rows }))
    expect(html).toContain('Показано 100 из 130')
    expect(html).toContain('Показать ещё 100')
    expect(html).not.toContain('p120@mail.kg')
  })
})
