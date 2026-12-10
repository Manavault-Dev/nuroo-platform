/**
 * GET /orgs/:orgId/billing/status under Early Access Mode.
 *
 * Uses the REAL membership check (rbac.requireOrgMember) against a small fake
 * Firestore, because one of the things to prove is that turning the paywall off
 * does not turn off access control: free access to your own organization is not
 * access to somebody else's.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import Fastify from 'fastify'
import type { FastifyInstance } from 'fastify'

vi.mock('../../../config/index.js', () => ({
  config: { BILLING_MODE: 'manual', PLATFORM_ADMIN_SECRET: '' },
}))

vi.mock('@sentry/node', () => ({
  addBreadcrumb: vi.fn(),
  captureMessage: vi.fn(),
  captureException: vi.fn(),
}))

type Doc = Record<string, unknown>
let docs: Record<string, Doc | undefined> = {}

const ts = (date: Date) => ({ toDate: () => date, __ts: true })
const inDays = (days: number) => new Date(Date.now() + days * 86_400_000)

vi.mock('../../../infrastructure/database/firebase.js', () => {
  // A collection with nothing in it (subscription history, etc.) that still
  // answers the usual query chain.
  const emptyQuery: Record<string, unknown> = {}
  for (const m of ['where', 'orderBy', 'limit', 'select']) emptyQuery[m] = () => emptyQuery
  emptyQuery.get = async () => ({ empty: true, size: 0, docs: [] })

  const makeCollection = (path: string) => ({
    ...emptyQuery,
    doc: (id: string) => makeDoc(`${path}/${id}`),
  })
  const makeDoc = (path: string): Record<string, unknown> => ({
    get: async () => ({ exists: docs[path] !== undefined, data: () => docs[path], id: path }),
    set: vi.fn().mockResolvedValue(undefined),
    collection: (name: string) => makeCollection(`${path}/${name}`),
  })
  const db = {
    doc: (path: string) => makeDoc(path),
    collection: (name: string) => makeCollection(name),
  }
  return { getFirestore: () => db }
})

async function buildApp(uid: string): Promise<FastifyInstance> {
  const app = Fastify({ logger: false })
  app.addHook('onRequest', async (request) => {
    ;(request as unknown as { user: unknown }).user = { uid, claims: {} }
  })
  const { subscriptionRoutes } = await import('../subscription.routes.js')
  await app.register(subscriptionRoutes)
  await app.ready()
  return app
}

function member(orgId: string, uid: string) {
  docs[`organizations/${orgId}/members/${uid}`] = { uid, role: 'org_admin', status: 'active' }
}

describe('GET /orgs/:orgId/billing/status — Early Access Mode', () => {
  let app: FastifyInstance

  beforeEach(async () => {
    vi.resetModules()
    // This suite describes the platform when it CHARGES (free default off).
    vi.stubEnv('PLATFORM_FREE_ACCESS', 'false')
    const expiredTrial = {
      status: 'trialing',
      trialEndsAt: ts(inDays(-40)),
      plan: 'enterprise',
    }
    docs = {
      'organizations/oldOrg': { name: 'Old org', createdBy: 'owner1', billing: expiredTrial },
      'organizations/otherOrg': { name: 'Other org', createdBy: 'owner2', billing: expiredTrial },
    }
    member('oldOrg', 'owner1')
    member('otherOrg', 'owner2')
    app = await buildApp('owner1')
  })

  afterEach(async () => {
    vi.unstubAllEnvs()
    await app.close()
  })

  it('without early access an expired trial is not active (the paywall case)', async () => {
    const res = await app.inject({ method: 'GET', url: '/orgs/oldOrg/billing/status' })

    expect(res.statusCode).toBe(200)
    expect(res.json().active).toBe(false)
    expect(res.json().source).not.toBe('early_access')
  })

  it('platform-wide early access unlocks an expired trial and reports it', async () => {
    docs['system/appConfig'] = { earlyAccess: { enabled: true } }

    const res = await app.inject({ method: 'GET', url: '/orgs/oldOrg/billing/status' })
    const body = res.json()

    expect(res.statusCode).toBe(200)
    expect(body.active).toBe(true)
    expect(body.source).toBe('early_access')
    expect(body.billingStatus).toBe('early_access')
    expect(body.expiresAt).toBeNull()
    expect(body.billing.earlyAccess).toEqual({ scope: 'platform', endsAt: null })
    expect(res.headers['cache-control']).toContain('no-cache')
  })

  it('a running free trial is reported as early access, so no trial countdown is shown', async () => {
    docs['system/appConfig'] = { earlyAccess: { enabled: true } }
    docs['organizations/oldOrg'] = {
      ...docs['organizations/oldOrg'],
      billing: { status: 'trialing', trialEndsAt: ts(inDays(10)), plan: 'enterprise' },
    }

    const body = (await app.inject({ method: 'GET', url: '/orgs/oldOrg/billing/status' })).json()

    expect(body.active).toBe(true)
    expect(body.source).toBe('early_access')
    expect(body.billingStatus).toBe('early_access')
    expect(body.expiresAt).toBeNull()
  })

  it('a pilot period shows its end date', async () => {
    const endsAt = inDays(20)
    docs['organizations/oldOrg'] = {
      ...docs['organizations/oldOrg'],
      earlyAccess: { enabled: true, endsAt: ts(endsAt) },
    }

    const body = (await app.inject({ method: 'GET', url: '/orgs/oldOrg/billing/status' })).json()

    expect(body.active).toBe(true)
    expect(body.expiresAt).toBe(endsAt.toISOString())
    expect(body.billing.earlyAccess.scope).toBe('org')
  })

  it('after the pilot ends the organization is not active again, but still exists with its data', async () => {
    docs['organizations/oldOrg'] = {
      ...docs['organizations/oldOrg'],
      earlyAccess: { enabled: true, endsAt: ts(inDays(-1)) },
    }

    const res = await app.inject({ method: 'GET', url: '/orgs/oldOrg/billing/status' })

    expect(res.statusCode).toBe(200)
    expect(res.json().active).toBe(false)
    expect(docs['organizations/oldOrg']?.name).toBe('Old org')
  })

  it('a paid subscription keeps its own plan and status under platform-wide early access', async () => {
    docs['system/appConfig'] = { earlyAccess: { enabled: true } }
    docs['organizations/oldOrg'] = {
      name: 'Paying org',
      createdBy: 'owner1',
      billing: {
        status: 'active',
        plan: 'growth',
        provider: 'stripe',
        currentPeriodEnd: ts(inDays(20)),
      },
    }

    const body = (await app.inject({ method: 'GET', url: '/orgs/oldOrg/billing/status' })).json()

    expect(body.active).toBe(true)
    expect(body.source).not.toBe('early_access')
    expect(body.billingStatus).toBe('active')
    expect(body.billing.earlyAccess).toBeNull()
  })

  it('does not let a member of one organization read another one, with early access on', async () => {
    docs['system/appConfig'] = { earlyAccess: { enabled: true } }
    docs['organizations/otherOrg'] = {
      ...docs['organizations/otherOrg'],
      earlyAccess: { enabled: true },
    }

    // owner1 belongs to oldOrg only
    const res = await app.inject({ method: 'GET', url: '/orgs/otherOrg/billing/status' })

    expect(res.statusCode).toBe(403)
    expect(res.json().active).toBeUndefined()
  })

  it('does not let a stranger read an organization that has early access', async () => {
    docs['organizations/oldOrg'] = {
      ...docs['organizations/oldOrg'],
      earlyAccess: { enabled: true },
    }
    const stranger = await buildApp('stranger')

    const res = await stranger.inject({ method: 'GET', url: '/orgs/oldOrg/billing/status' })
    await stranger.close()

    expect(res.statusCode).toBe(403)
  })

  it('a suspended organization stays blocked even with platform-wide early access', async () => {
    docs['system/appConfig'] = { earlyAccess: { enabled: true } }
    docs['organizations/oldOrg'] = {
      name: 'Suspended',
      createdBy: 'owner1',
      billing: { status: 'suspended' },
    }

    const body = (await app.inject({ method: 'GET', url: '/orgs/oldOrg/billing/status' })).json()

    expect(body.active).toBe(false)
    expect(body.source).not.toBe('early_access')
  })
})

describe('GET /orgs/:orgId/billing/status — free by default (no paywall)', () => {
  let app: FastifyInstance

  beforeEach(async () => {
    vi.resetModules()
    vi.unstubAllEnvs() // PLATFORM_FREE_ACCESS not set, no flags anywhere
    const expiredTrial = { status: 'trialing', trialEndsAt: ts(inDays(-40)), plan: 'enterprise' }
    docs = {
      'organizations/oldOrg': { name: 'Old org', createdBy: 'owner1', billing: expiredTrial },
      'organizations/noBilling': { name: 'No billing', createdBy: 'owner1' },
      'organizations/otherOrg': { name: 'Other org', createdBy: 'owner2', billing: expiredTrial },
    }
    member('oldOrg', 'owner1')
    member('noBilling', 'owner1')
    member('otherOrg', 'owner2')
    app = await buildApp('owner1')
  })

  afterEach(async () => {
    await app.close()
  })

  it('an expired trial with no flags anywhere is active, so the web shows no paywall', async () => {
    const res = await app.inject({ method: 'GET', url: '/orgs/oldOrg/billing/status' })
    const body = res.json()

    expect(res.statusCode).toBe(200)
    expect(body.active).toBe(true)
    expect(body.source).toBe('early_access')
    expect(body.billingStatus).toBe('early_access')
    expect(body.expiresAt).toBeNull()
  })

  it('an organization that never had any billing is active too', async () => {
    const body = (await app.inject({ method: 'GET', url: '/orgs/noBilling/billing/status' })).json()

    expect(body.active).toBe(true)
    expect(body.source).toBe('early_access')
  })

  it('an explicit "enabled: false" brings the paywall back (the architecture is intact)', async () => {
    docs['system/appConfig'] = { earlyAccess: { enabled: false } }

    const body = (await app.inject({ method: 'GET', url: '/orgs/oldOrg/billing/status' })).json()

    expect(body.active).toBe(false)
  })

  it('free access is not access to somebody else’s organization', async () => {
    const res = await app.inject({ method: 'GET', url: '/orgs/otherOrg/billing/status' })

    expect(res.statusCode).toBe(403)
  })
})
