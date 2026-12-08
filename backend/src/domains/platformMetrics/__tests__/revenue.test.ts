import { describe, expect, it } from 'vitest'
import { read, utils } from 'xlsx'

import { computeMetrics } from '../metrics.js'
import { buildMetricsWorkbook } from '../report.js'
import { computeRevenue, finikEntry, parseRevenueInput, type RevenueEntry } from '../revenue.js'

const TODAY = '2026-12-09'
const RANGE = { from: '2026-12-01', to: '2026-12-31' }

let seq = 0
const entry = (over: Partial<RevenueEntry>): RevenueEntry => ({
  id: `e${++seq}`,
  source: 'manual',
  orgId: 'org1',
  orgName: 'Альфа',
  amount: 1000,
  currency: 'KGS',
  receivedOn: '2026-12-05',
  periodStart: '2026-12',
  months: 1,
  method: 'bank_transfer',
  note: '',
  createdAt: null,
  ...over,
})

describe('parseRevenueInput', () => {
  const valid = {
    orgId: 'org1',
    amount: '5000.456',
    currency: 'KGS',
    receivedOn: '2026-12-05',
    method: 'cash',
  }

  it('fills the period from the day received and rounds the amount', () => {
    const r = parseRevenueInput(valid, TODAY)
    expect(r).toEqual({
      ok: true,
      value: {
        orgId: 'org1',
        orgName: '',
        amount: 5000.46,
        currency: 'KGS',
        receivedOn: '2026-12-05',
        periodStart: '2026-12',
        months: 1,
        method: 'cash',
        note: '',
      },
    })
  })

  it.each([
    [{ ...valid, orgId: undefined }, 'organization'],
    [{ ...valid, amount: 0 }, 'amount'],
    [{ ...valid, amount: 'abc' }, 'amount'],
    [{ ...valid, currency: 'XXX' }, 'currency'],
    [{ ...valid, receivedOn: '2026-12-10' }, 'future'],
    [{ ...valid, receivedOn: '05.12.2026' }, 'receivedOn'],
    [{ ...valid, periodStart: '2026-13' }, 'periodStart'],
    [{ ...valid, months: 0 }, 'months'],
    [{ ...valid, months: 1.5 }, 'months'],
    [{ ...valid, method: 'finik' }, 'method'],
    [{ ...valid, orgId: '../x' }, 'orgId'],
    [{ ...valid, note: 'x'.repeat(501) }, 'note'],
  ])('refuses %j', (body, word) => {
    const r = parseRevenueInput(body, TODAY)
    expect(r.ok).toBe(false)
    expect('error' in r && r.error).toContain(word)
  })

  it('accepts a payer typed by name, without an organization', () => {
    const r = parseRevenueInput({ ...valid, orgId: '', orgName: '  Грант  ' }, TODAY)
    expect(r).toMatchObject({ ok: true, value: { orgId: null, orgName: 'Грант' } })
  })
})

describe('finikEntry', () => {
  const toDate = (v: unknown) => (v ? new Date(String(v)) : null)
  const name = () => 'Бета'

  it('turns a completed payment into an entry on the day it was paid', () => {
    const e = finikEntry(
      'p1',
      {
        status: 'completed',
        amount: 4900,
        currency: 'KGS',
        orgId: 'org2',
        planId: 'growth',
        completedAt: '2026-11-30T20:00:00Z',
      },
      name,
      toDate
    )
    expect(e).toMatchObject({
      id: 'finik:p1',
      source: 'finik',
      orgName: 'Бета',
      amount: 4900,
      receivedOn: '2026-12-01',
      periodStart: '2026-12',
      months: 1,
      method: 'finik',
    })
  })

  it('ignores payments that did not go through', () => {
    for (const status of ['pending', 'failed', 'cancelled']) {
      expect(
        finikEntry('p', { status, amount: 1, createdAt: '2026-12-01' }, name, toDate)
      ).toBeNull()
    }
  })
})

describe('computeRevenue', () => {
  it('totals what was received in the period and before it, per currency', () => {
    const report = computeRevenue(
      [
        entry({ amount: 1000, receivedOn: '2026-12-05' }),
        entry({ amount: 500, receivedOn: '2026-11-15', periodStart: '2026-11' }),
        entry({ amount: 100, currency: 'USD', receivedOn: '2026-12-06', orgId: 'org3' }),
      ],
      RANGE,
      TODAY
    )
    const kgs = report.totals.find((t) => t.currency === 'KGS')
    expect(kgs).toMatchObject({
      received: 1000,
      previousReceived: 500,
      growthPct: 100,
      allTime: 1500,
    })
    expect(report.totals.find((t) => t.currency === 'USD')).toMatchObject({
      received: 100,
      mrr: 100,
    })
    expect(report.entries.map((e) => e.amount)).toEqual([100, 1000])
  })

  it('spreads an annual payment over its months for MRR', () => {
    const report = computeRevenue(
      [
        entry({ amount: 12000, receivedOn: '2026-10-01', periodStart: '2026-10', months: 12 }),
        entry({ amount: 3000, orgId: 'org2', receivedOn: '2026-12-02' }),
      ],
      { from: '2026-10-01', to: '2026-12-31' },
      TODAY
    )
    const kgs = report.totals[0]
    expect(kgs).toMatchObject({ mrr: 4000, arr: 48000, payingOrgs: 2, arpa: 2000 })
    expect(report.byMonth).toEqual([
      { month: '2026-10', currency: 'KGS', received: 12000, recognized: 1000 },
      { month: '2026-11', currency: 'KGS', received: 0, recognized: 1000 },
      { month: '2026-12', currency: 'KGS', received: 3000, recognized: 4000 },
    ])
  })

  it('counts a payer named by hand once, whatever the letter case', () => {
    const report = computeRevenue(
      [entry({ orgId: null, orgName: 'Грант' }), entry({ orgId: null, orgName: 'грант' })],
      RANGE,
      TODAY
    )
    expect(report.totals[0].payingOrgs).toBe(1)
  })

  it('groups the period by method', () => {
    const report = computeRevenue(
      [
        entry({ method: 'cash' }),
        entry({ method: 'cash' }),
        entry({ method: 'finik', source: 'finik' }),
      ],
      RANGE,
      TODAY
    )
    expect(report.byMethod).toEqual([
      { method: 'cash', currency: 'KGS', amount: 2000, count: 2 },
      { method: 'finik', currency: 'KGS', amount: 1000, count: 1 },
    ])
  })
})

describe('buildMetricsWorkbook', () => {
  it('writes every sheet, with numbers as numbers and formulas defused', () => {
    const now = new Date('2026-12-09T06:00:00Z')
    const metrics = computeMetrics(
      { users: [], orgs: [], activity: [], testConfig: { orgIds: [], emails: [] } },
      RANGE,
      now
    )
    const revenue = computeRevenue(
      [entry({ orgId: null, orgName: '=HYPERLINK("x")', amount: 2500 })],
      RANGE,
      TODAY
    )

    const book = read(buildMetricsWorkbook(metrics, revenue, 'ru'))

    expect(book.SheetNames).toEqual([
      'Сводка',
      'Воронки',
      'По неделям',
      'По дням',
      'Доход по месяцам',
      'Поступления',
      'Удержание',
    ])
    const payments = utils.sheet_to_json<unknown[]>(book.Sheets['Поступления'], { header: 1 })
    expect(payments[1][2]).toBe(2500)
    expect(String(payments[1][1]).startsWith('=')).toBe(false)
    const days = utils.sheet_to_json<unknown[]>(book.Sheets['По дням'], { header: 1 })
    expect(days).toHaveLength(32) // header + 31 days of December
    const funnels = utils.sheet_to_json<unknown[]>(book.Sheets['Воронки'], { header: 1 })
    expect(funnels[1].slice(0, 2)).toEqual(['Импортированные публичные карточки', 0])
  })
})
