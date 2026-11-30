/**
 * GET /invites/preview/:code — public lookup the staff registration page uses to
 * say WHERE a specialist is being invited before they create an account.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import Fastify from 'fastify'
import type { FastifyInstance } from 'fastify'

type Doc = Record<string, unknown>
let docs: Record<string, Doc | undefined> = {}

const ts = (date: Date) => ({ toDate: () => date })
const inDays = (days: number) => new Date(Date.now() + days * 86_400_000)

vi.mock('../../../infrastructure/database/firebase.js', () => ({
  getFirestore: () => ({
    doc: (path: string) => ({
      get: async () => ({ exists: docs[path] !== undefined, data: () => docs[path] }),
    }),
  }),
}))

// Imported by the same module but not used by the preview route.
vi.mock('../../../infrastructure/audit/audit.js', () => ({ writeAudit: vi.fn() }))
vi.mock('../../organizations/orgTransfer.service.js', () => ({
  OWNERSHIP_TRANSFER_TYPE: 'ownership_transfer',
  completeOwnershipTransfer: vi.fn(),
}))
vi.mock('../../payments/planLimits.js', () => ({ checkOrgCanAddSpecialist: vi.fn() }))
vi.mock('../../../modules/notifications/index.js', () => ({ dispatch: vi.fn() }))

async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({ logger: false })
  // The real server registers @fastify/rate-limit; the route's per-route config is inert without it.
  const { invitesAcceptRoute } = await import('../invitesAccept.routes.js')
  await app.register(invitesAcceptRoute)
  await app.ready()
  return app
}

describe('GET /invites/preview/:code', () => {
  let app: FastifyInstance

  beforeEach(async () => {
    vi.resetModules()
    docs = {
      'organizations/org1': { name: 'AlphaKids', isActive: true },
      'invites/ABC123': { orgId: 'org1', role: 'specialist', isActive: true, usedCount: 0 },
    }
    app = await buildApp()
  })

  afterEach(async () => {
    await app.close()
  })

  it('returns the organization name and role for a valid code', async () => {
    const res = await app.inject({ method: 'GET', url: '/invites/preview/ABC123' })

    expect(res.statusCode).toBe(200)
    expect(res.json()).toEqual({ ok: true, orgName: 'AlphaKids', role: 'specialist' })
  })

  it('accepts the code in any letter case', async () => {
    const res = await app.inject({ method: 'GET', url: '/invites/preview/abc123' })

    expect(res.statusCode).toBe(200)
    expect(res.json().orgName).toBe('AlphaKids')
  })

  it('reports an admin invite as org_admin', async () => {
    docs['invites/ADMIN1'] = { orgId: 'org1', role: 'org_admin', isActive: true }

    const res = await app.inject({ method: 'GET', url: '/invites/preview/ADMIN1' })

    expect(res.json().role).toBe('org_admin')
  })

  it.each([
    ['an unknown code', 'NOPE00', undefined],
    ['a deactivated invite', 'OFF111', { orgId: 'org1', role: 'specialist', isActive: false }],
    [
      'an expired invite',
      'OLD222',
      { orgId: 'org1', role: 'specialist', isActive: true, expiresAt: ts(inDays(-1)) },
    ],
    [
      'an invite that is used up',
      'USED33',
      { orgId: 'org1', role: 'specialist', isActive: true, maxUses: 1, usedCount: 1 },
    ],
    [
      'an invite pointing at a missing organization',
      'GONE44',
      { orgId: 'ghost', role: 'specialist' },
    ],
  ])('answers 404 for %s, with the same body each time', async (_label, code, invite) => {
    if (invite) docs[`invites/${code}`] = invite

    const res = await app.inject({ method: 'GET', url: `/invites/preview/${code}` })

    expect(res.statusCode).toBe(404)
    expect(res.json()).toEqual({ error: 'Invalid or expired invite' })
  })

  it('answers 404 when the organization is not active', async () => {
    docs['organizations/org1'] = { name: 'AlphaKids', isActive: false }

    const res = await app.inject({ method: 'GET', url: '/invites/preview/ABC123' })

    expect(res.statusCode).toBe(404)
  })

  it('does not leak anything beyond the organization name and role', async () => {
    docs['invites/ABC123'] = {
      orgId: 'org1',
      role: 'specialist',
      isActive: true,
      createdBy: 'secret-uid',
      usedCount: 2,
    }

    const body = (await app.inject({ method: 'GET', url: '/invites/preview/ABC123' })).json()

    expect(Object.keys(body).sort()).toEqual(['ok', 'orgName', 'role'])
  })
})
