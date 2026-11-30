import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import Fastify from 'fastify'
import type { FastifyInstance } from 'fastify'
import { createMemoryDb } from './memoryDb.js'

type Member = { uid: string; role: 'org_admin' | 'specialist' }
let member: Member = { uid: 'admin1', role: 'org_admin' }
vi.mock('../../../infrastructure/auth/rbac.js', () => ({
  requireOrgAdmin: async (
    _req: unknown,
    reply: { code: (n: number) => { send: (b: unknown) => void } }
  ) => {
    if (member.role !== 'org_admin') {
      reply.code(403).send({ error: 'Only organization admins can perform this action' })
      return null
    }
    return member
  },
}))
let hasFinance = true
vi.mock('../planLimits.js', () => ({
  checkOrgHasFeature: async () =>
    hasFinance ? { ok: true } : { ok: false, error: 'Finance module' },
}))
vi.mock('../../../config/index.js', () => ({ config: {} }))
vi.mock('@sentry/node', () => ({ captureMessage: vi.fn(), captureException: vi.fn() }))
vi.mock('firebase-admin', () => ({
  default: { firestore: { FieldValue: { serverTimestamp: () => new Date() } } },
}))
const providerStatus = vi.hoisted(() => ({ value: 'pending' as string }))
vi.mock('../providers/registry.js', () => ({
  getOrgPaymentProvider: async () => ({
    name: 'finik',
    getPaymentStatus: async () => providerStatus.value,
  }),
}))

const { db, store, ts } = createMemoryDb()
vi.mock('../../../infrastructure/database/firebase.js', () => ({ getFirestore: () => db }))

describe('checking payments against the provider (routes)', () => {
  let app: FastifyInstance
  beforeEach(async () => {
    store.clear()
    member = { uid: 'admin1', role: 'org_admin' }
    hasFinance = true
    providerStatus.value = 'pending'
    store.set('organizations/o1/invoices/a', {
      orgId: 'o1',
      parentId: 'p1',
      childId: 'c1',
      amount: 5000,
      currency: 'KGS',
      description: 'Декабрь',
      dueDate: '2026-12-10',
      status: 'pending',
      providerPaymentId: 'pay-a',
      paymentUrl: 'https://pay/a',
      createdBy: 'system',
      createdAt: ts('2026-12-01T00:00:00Z'),
      updatedAt: ts('2026-12-01T00:00:00Z'),
    })
    app = Fastify({ logger: false })
    const { billingReconciliationRoutes } = await import('../billingReconciliation.routes.js')
    await app.register(billingReconciliationRoutes)
    await app.ready()
  })
  afterEach(async () => {
    await app.close()
  })

  const get = () => app.inject({ method: 'GET', url: '/orgs/o1/billing/reconciliation' })
  const run = () => app.inject({ method: 'POST', url: '/orgs/o1/billing/reconcile' })

  it('has nothing to show before the first check', async () => {
    expect((await get()).json()).toEqual({ ok: true, lastRun: null, incidents: [] })
  })

  it('checks now, recovers a payment Finik has, and shows the result afterwards', async () => {
    providerStatus.value = 'paid'

    const res = await run()

    expect(res.json().result).toMatchObject({ checked: 1, healed: 1 })
    expect(store.get('organizations/o1/invoices/a')?.status).toBe('paid')
    const after = (await get()).json()
    expect(after.lastRun).toMatchObject({ checked: 1, healed: 1 })
    expect(typeof after.lastRun.at).toBe('string')
  })

  it('lists the problems nobody has dealt with, and lets an admin close one', async () => {
    providerStatus.value = 'expired'
    await run()
    const [incident] = (await get()).json().incidents
    expect(incident).toMatchObject({ kind: 'payment_link_dead', invoiceId: 'a', resolved: false })

    const closed = await app.inject({
      method: 'POST',
      url: `/orgs/o1/billing/incidents/${incident.id}/resolve`,
    })

    expect(closed.json()).toEqual({ ok: true })
    expect((await get()).json().incidents).toEqual([])
    expect(store.get(`paymentIncidents/${incident.id}`)).toMatchObject({
      resolved: true,
      resolvedBy: 'admin1',
    })
  })

  it('cannot close another organization’s incident, and says nothing about whether it exists', async () => {
    store.set('paymentIncidents/other', { orgId: 'o2', resolved: false, kind: 'payment_link_dead' })

    const res = await app.inject({
      method: 'POST',
      url: '/orgs/o1/billing/incidents/other/resolve',
    })
    const missing = await app.inject({
      method: 'POST',
      url: '/orgs/o1/billing/incidents/nope/resolve',
    })

    expect(res.statusCode).toBe(404)
    expect(missing.statusCode).toBe(404)
    expect(res.json()).toEqual(missing.json())
    expect(store.get('paymentIncidents/other')?.resolved).toBe(false)
  })

  it('is only for organization admins', async () => {
    member = { uid: 'spec1', role: 'specialist' }

    expect((await get()).statusCode).toBe(403)
    expect((await run()).statusCode).toBe(403)
    expect(store.get('organizations/o1/invoices/a')?.status).toBe('pending')
  })

  it('needs the finance module to run a check', async () => {
    hasFinance = false

    const res = await run()

    expect(res.statusCode).toBe(403)
    expect(res.json()).toMatchObject({ code: 'PLAN_UPGRADE_REQUIRED' })
  })
})
