/**
 * GET /parent/children/:childId/billing — a family with two children in one centre gets
 * the bill of the child it asked about, never a sibling's or a stranger's.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import Fastify from 'fastify'
import type { FastifyInstance } from 'fastify'
import { FakeDb } from '../../orgPosts/__tests__/fakeFirestore.js'

const db = new FakeDb()

vi.mock('../../../infrastructure/database/firebase.js', () => ({ getFirestore: () => db }))
vi.mock('../../../modules/notifications/index.js', () => ({ dispatch: vi.fn() }))
vi.mock('../../activity/activity.service.js', () => ({ createFeedItem: vi.fn() }))

async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({ logger: false })
  app.addHook('onRequest', async (request) => {
    const uid = request.headers['x-test-uid'] as string | undefined
    if (uid)
      (request as unknown as { user: unknown }).user = { uid, email: `${uid}@x.test`, claims: {} }
  })
  const { parentTasksRoute } = await import('../parentTasks.routes.js')
  await app.register(parentTasksRoute)
  await app.ready()
  return app
}

const as = (uid: string) => ({ 'x-test-uid': uid })

describe('a family’s monthly bill', () => {
  let app: FastifyInstance

  beforeEach(async () => {
    db.docs.clear()
    db.seed('organizations/o1/children/aylin', { assigned: true, parentUserId: 'mom' })
    db.seed('organizations/o1/children/timur', { assigned: true, parentUserId: 'mom' })
    db.seed('organizations/o1/children/x1', { assigned: true, parentUserId: 'other' })
    db.seed('organizations/o1/monthlyFees/2026-12_aylin', { amount: 5000, status: 'paid' })
    db.seed('organizations/o1/monthlyFees/2026-12_timur', { amount: 4000, status: 'pending' })
    app = await buildApp()
  })
  afterEach(async () => {
    await app.close()
  })

  const bill = (uid: string, childId: string) =>
    app.inject({
      method: 'GET',
      url: `/parent/children/${childId}/billing?orgId=o1&month=2026-12`,
      headers: as(uid),
    })

  it('each child has their own bill', async () => {
    expect((await bill('mom', 'aylin')).json()).toMatchObject({ childId: 'aylin', amount: 5000 })
    expect((await bill('mom', 'timur')).json()).toMatchObject({ childId: 'timur', amount: 4000 })
  })

  it('asking about someone else’s child is refused — no sibling is shown instead', async () => {
    expect((await bill('mom', 'x1')).statusCode).toBe(403)
    expect((await bill('mom', 'nobody')).statusCode).toBe(403)
  })

  it('older app versions that send the parent’s own id still get a bill', async () => {
    const res = await bill('mom', 'mom')
    expect(res.statusCode).toBe(200)
    expect(['aylin', 'timur']).toContain(res.json().childId)
  })
})
