/**
 * Leads are future clients' names and phone numbers: only admins work with them —
 * the menu hides them from specialists, and the server refuses them too.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import Fastify from 'fastify'
import type { FastifyInstance } from 'fastify'
import { FakeDb } from '../../orgPosts/__tests__/fakeFirestore.js'

const db = new FakeDb()

vi.mock('../../../config/index.js', () => ({ config: { PLATFORM_ADMIN_SECRET: '' } }))
vi.mock('../../../infrastructure/database/firebase.js', () => ({ getFirestore: () => db }))
vi.mock('../../payments/planLimits.js', () => ({
  checkOrgHasFeature: vi.fn().mockResolvedValue({ ok: true }),
}))

async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({ logger: false })
  app.addHook('onRequest', async (request) => {
    const uid = request.headers['x-test-uid'] as string | undefined
    if (uid)
      (request as unknown as { user: unknown }).user = { uid, email: `${uid}@x.test`, claims: {} }
  })
  const { leadsRoute } = await import('../leads.routes.js')
  await app.register(leadsRoute)
  await app.ready()
  return app
}

const as = (uid: string) => ({ 'x-test-uid': uid })

describe('leads are for admins', () => {
  let app: FastifyInstance

  beforeEach(async () => {
    db.docs.clear()
    db.seed('organizations/o1', { name: 'ABC Center' })
    db.seed('organizations/o1/members/admin1', { role: 'org_admin', status: 'active' })
    db.seed('organizations/o1/members/spec1', { role: 'specialist', status: 'active' })
    db.seed('organizations/o1/leads/l1', {
      parentName: 'Мама',
      phone: '+996555000000',
      status: 'new',
      branchId: null,
    })
    app = await buildApp()
  })
  afterEach(async () => {
    await app.close()
  })

  it('a specialist can neither read, add, change nor delete leads', async () => {
    for (const [method, url, payload] of [
      ['GET', '/orgs/o1/leads', undefined],
      ['GET', '/orgs/o1/leads/analytics', undefined],
      ['POST', '/orgs/o1/leads', { parentName: 'X', phone: '+996555111111' }],
      ['PATCH', '/orgs/o1/leads/l1', { status: 'contacted' }],
      ['DELETE', '/orgs/o1/leads/l1', undefined],
    ] as const) {
      const res = await app.inject({ method, url, headers: as('spec1'), payload })
      expect(res.statusCode, `${method} ${url}`).toBe(403)
    }
    expect(db.docs.get('organizations/o1/leads/l1')).toMatchObject({ status: 'new' })
  })

  it('an admin still sees them', async () => {
    const res = await app.inject({ method: 'GET', url: '/orgs/o1/leads', headers: as('admin1') })
    expect(res.statusCode).toBe(200)
  })
})
