import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import Fastify from 'fastify'
import type { FastifyInstance } from 'fastify'

const cfg = vi.hoisted(() => ({ CRON_SECRET: 'cron-secret' as string | undefined }))
vi.mock('../../../config/index.js', () => ({ config: cfg }))
vi.mock('@sentry/node', () => ({ captureMessage: vi.fn(), captureException: vi.fn() }))
const released = vi.hoisted(() => vi.fn())
vi.mock('../../booking/bookingPayment.service.js', () => ({ releaseAllExpiredHolds: released }))
const reminded = vi.hoisted(() => vi.fn())
vi.mock('../../booking/bookingReminders.service.js', () => ({
  sendDueBookingReminders: reminded,
}))
vi.mock('../billingDaily.js', () => ({ runDailyBilling: vi.fn() }))
vi.mock('../../../infrastructure/database/firebase.js', () => ({ getFirestore: () => ({}) }))

describe('the hourly hold-release call', () => {
  let app: FastifyInstance
  beforeEach(async () => {
    cfg.CRON_SECRET = 'cron-secret'
    released.mockReset()
    released.mockResolvedValue({
      orgs: 2,
      checked: 3,
      released: 2,
      recoveredPayments: 1,
      skipped: 0,
      errors: 0,
    })
    app = Fastify({ logger: false })
    const { billingCronRoutes } = await import('../billingCron.routes.js')
    await app.register(billingCronRoutes)
    await app.ready()
  })
  afterEach(async () => {
    await app.close()
  })

  const call = (headers: Record<string, string> = {}, query = '') =>
    app.inject({ method: 'POST', url: `/internal/cron/booking-holds${query}`, headers })

  it('runs with the right secret and reports what it did', async () => {
    const res = await call({ 'x-cron-secret': 'cron-secret' })

    expect(res.statusCode).toBe(200)
    expect(res.json()).toMatchObject({ ok: true, released: 2, recoveredPayments: 1, dryRun: false })
    expect(released).toHaveBeenCalledWith(expect.anything(), { dryRun: false })
  })

  it('a dry run is passed on', async () => {
    await call({ 'x-cron-secret': 'cron-secret' }, '?dryRun=1')
    expect(released).toHaveBeenCalledWith(expect.anything(), { dryRun: true })
  })

  it('refuses a wrong or missing secret, and does nothing', async () => {
    expect((await call({ 'x-cron-secret': 'nope' })).statusCode).toBe(401)
    expect((await call()).statusCode).toBe(401)
    expect(released).not.toHaveBeenCalled()
  })

  it('refuses everything when no secret is configured', async () => {
    cfg.CRON_SECRET = undefined
    expect((await call({ 'x-cron-secret': 'cron-secret' })).statusCode).toBe(503)
    expect(released).not.toHaveBeenCalled()
  })
})

describe('the booking-reminders call', () => {
  let app: FastifyInstance
  beforeEach(async () => {
    cfg.CRON_SECRET = 'cron-secret'
    reminded.mockReset()
    reminded.mockResolvedValue({ orgs: 2, checked: 5, sent: 3, errors: 0 })
    app = Fastify({ logger: false })
    const { billingCronRoutes } = await import('../billingCron.routes.js')
    await app.register(billingCronRoutes)
    await app.ready()
  })
  afterEach(async () => {
    await app.close()
  })

  const call = (headers: Record<string, string> = {}, query = '') =>
    app.inject({
      method: 'POST',
      url: `/internal/cron/booking-reminders${query}`,
      headers: { 'content-type': 'application/json', ...headers },
      payload: '{}',
    })

  it('runs with the right secret and reports what it sent', async () => {
    const res = await call({ 'x-cron-secret': 'cron-secret' })

    expect(res.statusCode).toBe(200)
    expect(res.json()).toMatchObject({ ok: true, sent: 3, dryRun: false })
    expect(reminded).toHaveBeenCalledWith(expect.anything(), { dryRun: false })
  })

  it('a dry run is passed on', async () => {
    await call({ 'x-cron-secret': 'cron-secret' }, '?dryRun=1')
    expect(reminded).toHaveBeenCalledWith(expect.anything(), { dryRun: true })
  })

  it('refuses a wrong secret, and sends nothing', async () => {
    expect((await call({ 'x-cron-secret': 'nope' })).statusCode).toBe(401)
    expect(reminded).not.toHaveBeenCalled()
  })
})

describe('the scheduler calls the address the server really serves', () => {
  // The scheduled jobs in .github/workflows call production by URL. The payments domain is
  // registered under /v1 (see src/index.ts), so a URL without it answers 404 every run.
  const workflowPath = (file: string): string => {
    const yml = readFileSync(resolve(__dirname, '../../../../../.github/workflows', file), 'utf8')
    const url = /https:\/\/[^"\s]+\.run\.app(\/[^"?\s]+)/.exec(yml)
    if (!url) throw new Error(`no backend URL in ${file}`)
    return url[1]
  }

  it.each([
    ['billing-daily.yml', '/v1/internal/cron/billing-daily'],
    ['booking-holds.yml', '/v1/internal/cron/booking-holds'],
  ])('%s calls a route that exists', async (file, expected) => {
    cfg.CRON_SECRET = 'cron-secret'
    const app = Fastify({ logger: false })
    const { billingCronRoutes } = await import('../billingCron.routes.js')
    await app.register(async (v1) => v1.register(billingCronRoutes), { prefix: '/v1' })
    await app.ready()

    const path = workflowPath(file)
    expect(path).toBe(expected)
    // without the secret the route itself refuses: it is there
    expect((await app.inject({ method: 'POST', url: path })).statusCode).toBe(401)
    await app.close()
  })
})

describe('the server lets the scheduler in without a sign-in', () => {
  // A cron route that is missing from the sign-in exceptions in src/index.ts answers 401 to
  // the scheduler every time, and no route test notices: they register the route on its own.
  const read = (path: string) => readFileSync(resolve(__dirname, '../../..', path), 'utf8')
  const routes = [
    ...read('domains/payments/billingCron.routes.ts').matchAll(/'(\/internal\/cron\/[a-z-]+)'/g),
  ].map((m) => m[1])

  it('for every scheduled call there is', () => {
    expect(routes).toContain('/internal/cron/booking-reminders')
    const server = read('index.ts')
    for (const route of routes) expect(server).toContain(`urlPath.startsWith('${route}')`)
  })
})
