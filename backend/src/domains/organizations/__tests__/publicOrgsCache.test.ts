/**
 * The public marketplace list is cached for speed. A newly added or edited
 * organization must show up as soon as the cache is invalidated, not minutes
 * later.
 */
import { describe, it, expect, afterEach, vi } from 'vitest'
import Fastify from 'fastify'
import type { FastifyInstance } from 'fastify'

vi.mock('../../../infrastructure/auth/rbac.js', () => ({
  requireOrgMember: vi.fn(),
  requirePlatformAdmin: vi.fn(),
}))
vi.mock('../../../infrastructure/audit/audit.js', () => ({ writeAudit: vi.fn() }))
vi.mock('../../payments/planLimits.js', () => ({
  FREE_TRIAL_DAYS: 30,
  FREE_TRIAL_PLAN_ID: 'enterprise',
}))

const orgs = new Map<string, Record<string, unknown>>()

vi.mock('../../../infrastructure/database/firebase.js', () => ({
  getStorageBucket: vi.fn(),
  getFirestore: vi.fn(() => ({
    collection: () => ({
      where: () => ({
        limit: () => ({
          get: async () => ({
            docs: [...orgs.entries()].map(([id, data]) => ({ id, data: () => data })),
          }),
        }),
      }),
    }),
  })),
}))

const { orgsRoute, invalidatePublicOrgsCache } = await import('../orgs.routes.js')

describe('public organization list cache', () => {
  let app: FastifyInstance

  afterEach(async () => {
    await app?.close()
    orgs.clear()
    invalidatePublicOrgsCache()
  })

  const listNames = async () => {
    const res = await app.inject({ method: 'GET', url: '/api/organizations/public' })
    return (res.json().organizations as Array<{ name: string }>).map((o) => o.name)
  }

  it('shows a new organization right after the cache is invalidated', async () => {
    orgs.set('a', { name: 'Alpha', isPublicMarketplaceEnabled: true })
    app = Fastify({ logger: false })
    await app.register(orgsRoute)
    await app.ready()

    expect(await listNames()).toEqual(['Alpha'])

    orgs.set('b', { name: 'Beta', isPublicMarketplaceEnabled: true })
    expect(await listNames()).toEqual(['Alpha'])

    invalidatePublicOrgsCache()
    expect(await listNames()).toEqual(['Alpha', 'Beta'])
  })

  it('lets browsers and CDNs reuse the list for at most a minute', async () => {
    app = Fastify({ logger: false })
    await app.register(orgsRoute)
    await app.ready()

    const res = await app.inject({ method: 'GET', url: '/api/organizations/public' })

    expect(res.headers['cache-control']).toContain('max-age=60')
  })
})
