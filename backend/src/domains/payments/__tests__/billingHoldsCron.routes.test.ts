import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import Fastify from 'fastify'
import type { FastifyInstance } from 'fastify'

const cfg = vi.hoisted(() => ({ CRON_SECRET: 'cron-secret' as string | undefined }))
vi.mock('../../../config/index.js', () => ({ config: cfg }))
vi.mock('@sentry/node', () => ({ captureMessage: vi.fn(), captureException: vi.fn() }))
const released = vi.hoisted(() => vi.fn())
vi.mock('../../booking/bookingPayment.service.js', () => ({ releaseAllExpiredHolds: released }))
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
