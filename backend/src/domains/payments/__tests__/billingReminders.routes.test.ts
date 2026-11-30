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
vi.mock('../../../modules/notifications/notification.service.js', () => ({ dispatch: vi.fn() }))
vi.mock('../../../config/index.js', () => ({ config: {} }))
vi.mock('firebase-admin', () => ({ default: { firestore: { FieldValue: {} } } }))

const { db, store } = createMemoryDb()
vi.mock('../../../infrastructure/database/firebase.js', () => ({ getFirestore: () => db }))

describe('the reminder switch', () => {
  let app: FastifyInstance
  beforeEach(async () => {
    store.clear()
    store.set('organizations/o1', { name: 'ABC' })
    member = { uid: 'admin1', role: 'org_admin' }
    app = Fastify({ logger: false })
    const { billingRemindersRoutes } = await import('../billingReminders.routes.js')
    await app.register(billingRemindersRoutes)
    await app.ready()
  })
  afterEach(async () => {
    await app.close()
  })

  it('is on for an organization that never chose, and shows the schedule', async () => {
    const res = await app.inject({ method: 'GET', url: '/orgs/o1/billing/reminders' })

    expect(res.json()).toEqual({ ok: true, enabled: true, schedule: [-3, -1, 0, 1, 3, 7, 14] })
  })

  it('can be turned off and on again, remembering who did it', async () => {
    const off = await app.inject({
      method: 'PUT',
      url: '/orgs/o1/billing/reminders',
      payload: { enabled: false },
    })
    expect(off.json()).toEqual({ ok: true, enabled: false })
    expect(store.get('organizations/o1')?.billingReminders).toMatchObject({
      enabled: false,
      updatedBy: 'admin1',
    })
    expect(
      (await app.inject({ method: 'GET', url: '/orgs/o1/billing/reminders' })).json().enabled
    ).toBe(false)

    await app.inject({
      method: 'PUT',
      url: '/orgs/o1/billing/reminders',
      payload: { enabled: true },
    })
    expect(
      (await app.inject({ method: 'GET', url: '/orgs/o1/billing/reminders' })).json().enabled
    ).toBe(true)
  })

  it('only organization admins may look or change', async () => {
    member = { uid: 'spec1', role: 'specialist' }

    const get = await app.inject({ method: 'GET', url: '/orgs/o1/billing/reminders' })
    const put = await app.inject({
      method: 'PUT',
      url: '/orgs/o1/billing/reminders',
      payload: { enabled: false },
    })

    expect(get.statusCode).toBe(403)
    expect(put.statusCode).toBe(403)
    expect(store.get('organizations/o1')?.billingReminders).toBeUndefined()
  })

  it('refuses a value that is not true or false', async () => {
    const res = await app.inject({
      method: 'PUT',
      url: '/orgs/o1/billing/reminders',
      payload: { enabled: 'maybe' },
    })

    expect(res.statusCode).toBe(400)
  })
})
