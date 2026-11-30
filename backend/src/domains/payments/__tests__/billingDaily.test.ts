/**
 * The daily run for all organizations, and the endpoint the scheduler calls.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import Fastify from 'fastify'
import type { FastifyInstance } from 'fastify'
import { createMemoryDb } from './memoryDb.js'

const cfg = vi.hoisted(() => ({ CRON_SECRET: 'cron-secret' as string | undefined }))
vi.mock('../../../config/index.js', () => ({ config: cfg }))
vi.mock('@sentry/node', () => ({ captureMessage: vi.fn(), captureException: vi.fn() }))
vi.mock('firebase-admin', () => ({
  default: { firestore: { FieldValue: { serverTimestamp: () => new Date() } } },
}))

const pushes = vi.hoisted(() => ({ calls: [] as Array<Record<string, unknown>> }))
vi.mock('../../../modules/notifications/notification.service.js', () => ({
  dispatch: vi.fn(async (p: Record<string, unknown>) => void pushes.calls.push(p)),
}))

// Plans: which organizations have the finance module.
const noFinance = vi.hoisted(() => new Set<string>())
const boom = vi.hoisted(() => new Set<string>())
vi.mock('../planLimits.js', () => ({
  hasFeature: async (orgId: string) => {
    if (boom.has(orgId)) throw new Error('billing lookup failed')
    return !noFinance.has(orgId)
  },
}))

// Which organizations have Finik connected, and what it says about their payments.
const providers = vi.hoisted(() => new Map<string, string>())
vi.mock('../providers/registry.js', () => ({
  getOrgPaymentProvider: async (_db: unknown, orgId: string) =>
    providers.has(orgId)
      ? { name: 'finik', getPaymentStatus: async () => providers.get(orgId) }
      : null,
}))

const { db, store, ts } = createMemoryDb()
vi.mock('../../../infrastructure/database/firebase.js', () => ({ getFirestore: () => db }))

import { runDailyBilling } from '../billingDaily.js'

const NOW = new Date('2026-12-11T04:00:00Z') // 10:00 in Bishkek

function org(id: string) {
  store.set(`organizations/${id}`, { name: id })
}
function invoice(orgId: string, id: string, over: Record<string, unknown> = {}) {
  store.set(`organizations/${orgId}/invoices/${id}`, {
    orgId,
    parentId: `p-${orgId}-${id}`,
    childId: 'c1',
    amount: 5000,
    currency: 'KGS',
    description: 'Декабрь',
    dueDate: '2026-12-10', // yesterday: overdue
    status: 'pending',
    paymentUrl: 'https://pay',
    sourceType: 'monthly_tuition',
    createdBy: 'system',
    createdAt: ts('2026-12-01T00:00:00Z'),
    updatedAt: ts('2026-12-01T00:00:00Z'),
    ...over,
  })
}
const status = (orgId: string, id: string) =>
  store.get(`organizations/${orgId}/invoices/${id}`)?.status

beforeEach(() => {
  store.clear()
  pushes.calls.length = 0
  noFinance.clear()
  boom.clear()
  providers.clear()
  cfg.CRON_SECRET = 'cron-secret'
})

describe('runDailyBilling', () => {
  it('makes late invoices overdue and reminds the parents, in every organization', async () => {
    org('o1')
    org('o2')
    invoice('o1', 'a')
    invoice('o2', 'b')

    const result = await runDailyBilling(db, { now: NOW })

    expect(status('o1', 'a')).toBe('overdue')
    expect(status('o2', 'b')).toBe('overdue')
    expect(result).toMatchObject({ orgsChecked: 2, overdueMarked: 2, remindersSent: 2, errors: 0 })
    expect(pushes.calls.map((c) => c.type)).toEqual(['invoice_overdue', 'invoice_overdue'])
  })

  it('a parent hears about an overdue invoice once per stage, not every day', async () => {
    org('o1')
    invoice('o1', 'a')

    await runDailyBilling(db, { now: NOW }) // day 1 after the date: "overdue"
    await runDailyBilling(db, { now: new Date('2026-12-12T04:00:00Z') }) // day 2: nothing new
    await runDailyBilling(db, { now: new Date('2026-12-13T04:00:00Z') }) // day 3: next stage

    expect(pushes.calls).toHaveLength(2)
  })

  it('skips organizations whose plan has no finance module', async () => {
    org('o1')
    org('free')
    invoice('o1', 'a')
    invoice('free', 'b')
    noFinance.add('free')

    const result = await runDailyBilling(db, { now: NOW })

    expect(result).toMatchObject({ orgsChecked: 1, orgsWithoutFinance: 1 })
    expect(status('free', 'b')).toBe('pending')
  })

  it('one organization failing does not stop the others', async () => {
    org('bad')
    org('good')
    invoice('good', 'a')
    boom.add('bad')

    const result = await runDailyBilling(db, { now: NOW })

    expect(result.errors).toBe(1)
    expect(result.remindersSent).toBe(1)
    expect(status('good', 'a')).toBe('overdue')
  })

  it('counts the organizations that turned reminders off, and sends them nothing', async () => {
    store.set('organizations/o1', { name: 'o1', billingReminders: { enabled: false } })
    invoice('o1', 'a')

    const result = await runDailyBilling(db, { now: NOW })

    expect(result.remindersDisabledOrgs).toBe(1)
    expect(pushes.calls).toHaveLength(0)
  })

  it('a dry run reports what would happen and changes nothing', async () => {
    org('o1')
    invoice('o1', 'a')

    const result = await runDailyBilling(db, { now: NOW, dryRun: true })

    expect(result).toMatchObject({ dryRun: true, remindersSent: 1, overdueMarked: 0 })
    expect(status('o1', 'a')).toBe('pending')
    expect(pushes.calls).toHaveLength(0)
  })

  it('stops at its time limit and says so, leaving the rest for tomorrow', async () => {
    for (let i = 0; i < 12; i++) org(`o${i}`)

    const result = await runDailyBilling(db, { now: NOW, deadlineMs: -1 })

    expect(result.partial).toBe(true)
    expect(result.orgsChecked).toBe(0)
  })

  it('is quiet when there is nothing to do', async () => {
    org('o1')
    expect(await runDailyBilling(db, { now: NOW })).toMatchObject({
      orgsChecked: 1,
      overdueMarked: 0,
      remindersSent: 0,
      errors: 0,
      partial: false,
    })
  })
})

describe('the check against the payment provider, as part of the daily run', () => {
  it('recovers a payment Finik has that we missed, and counts it', async () => {
    org('o1')
    invoice('o1', 'a', { providerPaymentId: 'pay-a' })
    providers.set('o1', 'paid')

    const result = await runDailyBilling(db, { now: NOW })

    expect(status('o1', 'a')).toBe('paid')
    expect(result).toMatchObject({ paymentsRecovered: 1, reconciliationDiscrepancies: 1 })
  })

  it('records the payment BEFORE reminding, so a parent who already paid is not told to pay', async () => {
    org('o1')
    invoice('o1', 'a', { providerPaymentId: 'pay-a' })
    providers.set('o1', 'paid')

    await runDailyBilling(db, { now: NOW })

    expect(pushes.calls).toHaveLength(0)
  })

  it('does not send parents to a payment link the provider says is dead', async () => {
    org('o1')
    invoice('o1', 'a', { providerPaymentId: 'pay-a' })
    providers.set('o1', 'expired')

    const result = await runDailyBilling(db, { now: NOW })

    expect(result.newIncidents).toBe(1)
    expect(pushes.calls).toHaveLength(0)
  })

  it('raises a dead payment link as a new problem, once', async () => {
    org('o1')
    invoice('o1', 'a', { providerPaymentId: 'pay-a' })
    providers.set('o1', 'expired')

    const first = await runDailyBilling(db, { now: NOW })
    const second = await runDailyBilling(db, { now: new Date('2026-12-12T04:00:00Z') })

    expect(first.newIncidents).toBe(1)
    expect(second.newIncidents).toBe(0)
  })

  it('a dry run only looks', async () => {
    org('o1')
    invoice('o1', 'a', { providerPaymentId: 'pay-a' })
    providers.set('o1', 'paid')

    const result = await runDailyBilling(db, { now: NOW, dryRun: true })

    expect(result).toMatchObject({
      paymentsRecovered: 0,
      reconciliationDiscrepancies: 1,
      newIncidents: 0,
    })
    expect(status('o1', 'a')).toBe('pending')
  })

  it('organizations without Finik connected are simply not compared', async () => {
    org('o1')
    invoice('o1', 'a')

    const result = await runDailyBilling(db, { now: NOW })

    expect(result).toMatchObject({
      paymentsRecovered: 0,
      reconciliationDiscrepancies: 0,
      errors: 0,
    })
  })
})

describe('POST /internal/cron/billing-daily', () => {
  let app: FastifyInstance
  beforeEach(async () => {
    app = Fastify({ logger: false })
    const { billingCronRoutes } = await import('../billingCron.routes.js')
    await app.register(billingCronRoutes)
    await app.ready()
  })
  afterEach(async () => {
    await app.close()
  })

  const call = (url: string, headers: Record<string, string> = {}) =>
    app.inject({ method: 'POST', url, headers })

  it('does nothing without the secret', async () => {
    org('o1')
    invoice('o1', 'a')

    expect((await call('/internal/cron/billing-daily')).statusCode).toBe(401)
    expect((await call('/internal/cron/billing-daily?secret=wrong')).statusCode).toBe(401)
    expect(
      (await call('/internal/cron/billing-daily', { 'x-cron-secret': 'wrong' })).statusCode
    ).toBe(401)
    expect(status('o1', 'a')).toBe('pending')
    expect(pushes.calls).toHaveLength(0)
  })

  it('accepts the secret in a header (kept out of logs) or in the URL', async () => {
    org('o1')

    const header = await call('/internal/cron/billing-daily', { 'x-cron-secret': 'cron-secret' })
    const query = await call('/internal/cron/billing-daily?secret=cron-secret')

    expect(header.statusCode).toBe(200)
    expect(query.statusCode).toBe(200)
    expect(header.json()).toMatchObject({ ok: true, orgsChecked: 1 })
  })

  it('refuses everyone when no secret is configured, instead of running open', async () => {
    cfg.CRON_SECRET = undefined

    const res = await call('/internal/cron/billing-daily', { 'x-cron-secret': 'anything' })

    expect(res.statusCode).toBe(503)
  })

  it('?dryRun=1 only reports', async () => {
    org('o1')
    invoice('o1', 'a', { dueDate: '2000-01-01' })

    const res = await call('/internal/cron/billing-daily?dryRun=1', {
      'x-cron-secret': 'cron-secret',
    })

    expect(res.json()).toMatchObject({ ok: true, dryRun: true })
    expect(status('o1', 'a')).toBe('pending')
  })
})
