import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import Fastify from 'fastify'
import type { FastifyInstance } from 'fastify'

let isAdmin = true
const loadMetricsInputs = vi.fn()
const saveTestConfig = vi.fn()
const loadOrgOptions = vi.fn()
const loadRevenueEntries = vi.fn()
const createRevenueEntry = vi.fn()
const updateRevenueEntry = vi.fn()
const deleteRevenueEntry = vi.fn()
const loadPeopleExtras = vi.fn()

vi.mock('../../../infrastructure/auth/rbac.js', () => ({
  requirePlatformAdmin: vi.fn(
    async (
      req: { user?: { uid: string } },
      reply: { code: (n: number) => { send: (b: unknown) => unknown } }
    ) => {
      if (!isAdmin) {
        return reply.code(403).send({ error: 'Platform admin access required' }) as never
      }
      req.user = { uid: 'admin1' }
    }
  ),
}))
vi.mock('../../../infrastructure/database/firebase.js', () => ({
  getFirestore: () => ({}),
  getAuth: () => ({}),
}))
vi.mock('../metricsLoader.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../metricsLoader.js')>()),
  loadMetricsInputs: (...args: unknown[]) => loadMetricsInputs(...args),
  saveTestConfig: (...args: unknown[]) => saveTestConfig(...args),
}))
vi.mock('../peopleLoader.js', () => ({
  loadPeopleExtras: (...args: unknown[]) => loadPeopleExtras(...args),
}))
vi.mock('../revenueStore.js', () => ({
  loadOrgOptions: (...args: unknown[]) => loadOrgOptions(...args),
  loadRevenueEntries: (...args: unknown[]) => loadRevenueEntries(...args),
  createRevenueEntry: (...args: unknown[]) => createRevenueEntry(...args),
  updateRevenueEntry: (...args: unknown[]) => updateRevenueEntry(...args),
  deleteRevenueEntry: (...args: unknown[]) => deleteRevenueEntry(...args),
}))

import { clearMetricsCache, platformMetricsRoutes } from '../platformMetrics.routes.js'

const EMPTY = { users: [], orgs: [], activity: [], testConfig: { orgIds: [], emails: [] } }
const ENTRY = {
  orgId: 'org1',
  amount: 5000,
  currency: 'KGS',
  receivedOn: '2026-01-05',
  method: 'bank_transfer',
}

describe('platform metrics routes', () => {
  let app: FastifyInstance

  beforeEach(async () => {
    isAdmin = true
    clearMetricsCache()
    loadMetricsInputs.mockReset().mockResolvedValue(EMPTY)
    saveTestConfig.mockReset().mockResolvedValue(undefined)
    loadOrgOptions.mockReset().mockResolvedValue([{ id: 'org1', name: 'Альфа' }])
    loadRevenueEntries.mockReset().mockResolvedValue([])
    createRevenueEntry.mockReset().mockResolvedValue('new1')
    updateRevenueEntry.mockReset().mockResolvedValue(true)
    deleteRevenueEntry.mockReset().mockResolvedValue(true)
    loadPeopleExtras.mockReset().mockResolvedValue({ clients: new Map(), orgProfiles: new Map() })
    app = Fastify({ logger: false })
    await app.register(platformMetricsRoutes)
    await app.ready()
  })

  afterEach(async () => {
    await app.close()
  })

  it.each([
    ['GET', '/admin/metrics'],
    ['GET', '/admin/revenue'],
    ['POST', '/admin/revenue'],
    ['PUT', '/admin/revenue/x'],
    ['DELETE', '/admin/revenue/x'],
    ['GET', '/admin/report'],
    ['GET', '/admin/people'],
    ['GET', '/admin/people.xlsx'],
    ['PUT', '/admin/test-accounts'],
  ] as const)('%s %s refuses anyone who is not a platform admin', async (method, url) => {
    isAdmin = false
    const res = await app.inject({ method, url, payload: method === 'POST' ? ENTRY : undefined })
    expect(res.statusCode).toBe(403)
    expect(loadMetricsInputs).not.toHaveBeenCalled()
    expect(loadRevenueEntries).not.toHaveBeenCalled()
    expect(loadPeopleExtras).not.toHaveBeenCalled()
    expect(createRevenueEntry).not.toHaveBeenCalled()
    expect(deleteRevenueEntry).not.toHaveBeenCalled()
    expect(saveTestConfig).not.toHaveBeenCalled()
  })

  it('returns the metrics of the chosen days and reads the data once for a few minutes', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/admin/metrics?from=2026-01-01&to=2026-01-31',
    })
    expect(res.statusCode).toBe(200)
    expect(res.json()).toMatchObject({ range: { from: '2026-01-01', to: '2026-01-31' } })
    expect(res.json().byDay).toHaveLength(31)

    const url = '/admin/metrics?from=2026-01-01&to=2026-01-31'
    await app.inject({ method: 'GET', url })
    expect(loadMetricsInputs).toHaveBeenCalledTimes(1)
    await app.inject({ method: 'GET', url: `${url}&refresh=1` })
    expect(loadMetricsInputs).toHaveBeenCalledTimes(2)
    // another period needs activity from further back, so it reads again
    await app.inject({ method: 'GET', url: '/admin/metrics?from=2025-01-01&to=2025-12-31' })
    expect(loadMetricsInputs).toHaveBeenCalledTimes(3)
    expect(loadMetricsInputs.mock.calls[2][3]).toBe('2024-01-02') // 365 days before; 2024 is a leap year
  })

  it('refuses a broken range', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/admin/metrics?from=2026-01-31&to=2026-01-01',
    })
    expect(res.statusCode).toBe(400)
    expect(res.json().code).toBe('INVALID_RANGE')
  })

  it('returns the revenue report with the organizations to choose from', async () => {
    const res = await app.inject({ method: 'GET', url: '/admin/revenue' })
    expect(res.statusCode).toBe(200)
    expect(res.json().orgs).toEqual([{ id: 'org1', name: 'Альфа' }])
    expect(res.json().report).toMatchObject({ totals: [], entries: [] })
  })

  it('records a payment as the admin who entered it', async () => {
    const res = await app.inject({ method: 'POST', url: '/admin/revenue', payload: ENTRY })
    expect(res.statusCode).toBe(201)
    expect(res.json()).toEqual({ id: 'new1' })
    expect(createRevenueEntry).toHaveBeenCalledWith(
      {},
      expect.objectContaining({ orgId: 'org1', amount: 5000, periodStart: '2026-01', months: 1 }),
      [{ id: 'org1', name: 'Альфа' }],
      'admin1'
    )
  })

  it('refuses an invalid payment and an unknown organization', async () => {
    const bad = await app.inject({
      method: 'POST',
      url: '/admin/revenue',
      payload: { ...ENTRY, amount: -1 },
    })
    expect(bad.statusCode).toBe(400)
    const unknown = await app.inject({
      method: 'POST',
      url: '/admin/revenue',
      payload: { ...ENTRY, orgId: 'nope' },
    })
    expect(unknown.statusCode).toBe(404)
    expect(createRevenueEntry).not.toHaveBeenCalled()
  })

  it('corrects and removes an entry, and says when there is none', async () => {
    const put = await app.inject({ method: 'PUT', url: '/admin/revenue/e1', payload: ENTRY })
    expect(put.statusCode).toBe(200)
    const del = await app.inject({ method: 'DELETE', url: '/admin/revenue/e1' })
    expect(del.statusCode).toBe(200)
    expect(del.json()).toEqual({ id: 'e1' })
    expect(deleteRevenueEntry).toHaveBeenCalledWith({}, 'e1', 'admin1')

    deleteRevenueEntry.mockResolvedValue(false)
    const missing = await app.inject({ method: 'DELETE', url: '/admin/revenue/e2' })
    expect(missing.statusCode).toBe(404)
    // Finik entries ("finik:…") are not stored in the ledger and cannot be edited
    const finik = await app.inject({
      method: 'PUT',
      url: '/admin/revenue/finik:p1',
      payload: ENTRY,
    })
    expect(finik.statusCode).toBe(404)
    expect(updateRevenueEntry).toHaveBeenCalledTimes(1)
  })

  it('saves the hand-made test lists, cleaned, and reads the numbers again', async () => {
    const url = '/admin/metrics?from=2026-01-01&to=2026-01-31'
    await app.inject({ method: 'GET', url })
    const res = await app.inject({
      method: 'PUT',
      url: '/admin/test-accounts',
      payload: { orgIds: ['org1', 'org1'], emails: [' QA@Mail.kg '] },
    })
    expect(res.statusCode).toBe(200)
    expect(res.json()).toEqual({ orgIds: ['org1'], emails: ['qa@mail.kg'] })
    expect(saveTestConfig).toHaveBeenCalledWith(
      {},
      { orgIds: ['org1'], emails: ['qa@mail.kg'] },
      'admin1'
    )
    await app.inject({ method: 'GET', url })
    expect(loadMetricsInputs).toHaveBeenCalledTimes(2)
  })

  it.each([
    [{ orgIds: ['a/b'], emails: [] }],
    [{ orgIds: [], emails: ['not-an-email'] }],
    [{ orgIds: 'org1', emails: [] }],
    [{ orgIds: Array.from({ length: 501 }, (_, i) => `o${i}`), emails: [] }],
  ])('refuses a broken test list %#', async (payload) => {
    const res = await app.inject({ method: 'PUT', url: '/admin/test-accounts', payload })
    expect(res.statusCode).toBe(400)
    expect(saveTestConfig).not.toHaveBeenCalled()
  })

  it('sends the report as an Excel file named after the period', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/admin/report?from=2026-01-01&to=2026-01-31&lang=en',
    })
    expect(res.statusCode).toBe(200)
    expect(res.headers['content-type']).toContain('spreadsheetml')
    expect(res.headers['content-disposition']).toContain('nuroo-report_2026-01-01_2026-01-31.xlsx')
    expect(res.rawPayload.subarray(0, 2).toString()).toBe('PK')
  })

  describe('who uses Nuroo', () => {
    const user = {
      uid: 'u1',
      email: 'mum@mail.kg',
      createdAt: new Date('2026-11-20T06:00:00Z'),
      lastActiveAt: null,
      provider: 'password',
      staff: false,
      admin: false,
      demo: false,
      blocked: false,
      hasChild: false,
    }

    it('gives every account and organization with the summaries', async () => {
      loadMetricsInputs.mockResolvedValue({ ...EMPTY, users: [user] })
      loadPeopleExtras.mockResolvedValue({
        clients: new Map([
          ['u1', { country: 'KG', platform: 'ios', countries: ['KG'], platforms: ['ios'] }],
        ]),
        orgProfiles: new Map(),
      })

      const res = await app.inject({ method: 'GET', url: '/admin/people' })

      expect(res.statusCode).toBe(200)
      expect(res.headers['cache-control']).toBe('no-store')
      const body = res.json()
      expect(body.people[0]).toMatchObject({ uid: 'u1', country: 'KG', platform: 'ios' })
      expect(body.summary.byCountry[0]).toMatchObject({ country: 'KG', accounts: 1 })
    })

    it('hands over the same as a workbook', async () => {
      loadMetricsInputs.mockResolvedValue({ ...EMPTY, users: [user] })

      const res = await app.inject({ method: 'GET', url: '/admin/people.xlsx' })

      expect(res.statusCode).toBe(200)
      expect(res.headers['content-type']).toContain('spreadsheetml')
      expect(String(res.headers['content-disposition'])).toMatch(
        /nuroo-people_\d{4}-\d{2}-\d{2}\.xlsx/
      )
      expect(res.rawPayload.subarray(0, 2).toString()).toBe('PK')
    })

    it('says so, and does not leak the reason, when reading fails', async () => {
      loadMetricsInputs.mockRejectedValue(new Error('secret firestore detail'))

      const res = await app.inject({ method: 'GET', url: '/admin/people' })

      expect(res.statusCode).toBe(500)
      expect(res.body).not.toMatch(/secret/)
    })
  })
})
