import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import Fastify from 'fastify'
import type { FastifyInstance } from 'fastify'

let isAdmin = true
const loadPulseInputs = vi.fn()

vi.mock('../../../infrastructure/auth/rbac.js', () => ({
  requirePlatformAdmin: vi.fn(
    async (_req: unknown, reply: { code: (n: number) => { send: (b: unknown) => unknown } }) => {
      if (!isAdmin) {
        return reply.code(403).send({ error: 'Platform admin access required' }) as never
      }
    }
  ),
}))
vi.mock('../../../infrastructure/database/firebase.js', () => ({ getFirestore: () => ({}) }))
vi.mock('../orgPulse.service.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../orgPulse.service.js')>()),
  loadPulseInputs: (...args: unknown[]) => loadPulseInputs(...args),
}))

import { clearPulseCache, orgPulseRoute } from '../orgPulse.routes.js'

const EMPTY = { orgs: [], children: [], invites: [], posts: [], joinRequests: [] }

describe('GET /admin/pulse', () => {
  let app: FastifyInstance

  beforeEach(async () => {
    isAdmin = true
    clearPulseCache()
    loadPulseInputs.mockReset().mockResolvedValue(EMPTY)
    app = Fastify({ logger: false })
    await app.register(orgPulseRoute)
    await app.ready()
  })

  afterEach(async () => {
    await app.close()
  })

  it('refuses anyone who is not a platform admin, without reading any data', async () => {
    isAdmin = false

    const res = await app.inject({ method: 'GET', url: '/admin/pulse' })

    expect(res.statusCode).toBe(403)
    expect(loadPulseInputs).not.toHaveBeenCalled()
  })

  it('returns the report for a 7-day window by default', async () => {
    const res = await app.inject({ method: 'GET', url: '/admin/pulse' })

    expect(res.statusCode).toBe(200)
    expect(res.json()).toMatchObject({ windowDays: 7, orgs: [] })
    expect(Object.keys(res.json()).sort()).toEqual(
      ['funnel', 'generatedAt', 'orgs', 'period', 'previous', 'totals', 'windowDays'].sort()
    )
  })

  it('supports a 30-day window and rejects other values', async () => {
    const ok = await app.inject({ method: 'GET', url: '/admin/pulse?days=30' })
    const bad = await app.inject({ method: 'GET', url: '/admin/pulse?days=999' })

    expect(ok.json().windowDays).toBe(30)
    expect(bad.statusCode).toBe(400)
  })

  it('serves repeat requests from the cache until a refresh is asked for', async () => {
    await app.inject({ method: 'GET', url: '/admin/pulse' })
    await app.inject({ method: 'GET', url: '/admin/pulse' })
    expect(loadPulseInputs).toHaveBeenCalledTimes(1)

    await app.inject({ method: 'GET', url: '/admin/pulse?refresh=1' })
    expect(loadPulseInputs).toHaveBeenCalledTimes(2)
  })

  it('keeps separate cache entries per window', async () => {
    await app.inject({ method: 'GET', url: '/admin/pulse?days=7' })
    await app.inject({ method: 'GET', url: '/admin/pulse?days=30' })

    expect(loadPulseInputs).toHaveBeenCalledTimes(2)
  })

  it('answers 500 with a generic message when reading fails', async () => {
    loadPulseInputs.mockRejectedValue(new Error('firestore exploded: secret detail'))

    const res = await app.inject({ method: 'GET', url: '/admin/pulse' })

    expect(res.statusCode).toBe(500)
    expect(res.json()).toEqual({ error: 'Failed to build pulse report' })
  })
})
