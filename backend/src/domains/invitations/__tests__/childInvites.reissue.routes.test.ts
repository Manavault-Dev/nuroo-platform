/**
 * Inviting the parent of an existing child again: the profile shows the live link,
 * a new link keeps the phone check, and only an admin can issue it.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import Fastify from 'fastify'
import type { FastifyInstance } from 'fastify'

type Doc = Record<string, unknown>
let docs: Record<string, Doc | undefined> = {}
let role = 'org_admin'

vi.mock('firebase-admin', () => ({
  default: { firestore: { Timestamp: { now: () => ({ toMillis: () => 9_000 }) } } },
}))
vi.mock('../../../infrastructure/database/firebase.js', () => {
  const ref = (path: string) => ({
    get: async () => ({ exists: docs[path] !== undefined, data: () => docs[path] }),
    set: async (data: Doc) => {
      docs[path] = data
    },
    update: async (data: Doc) => {
      docs[path] = { ...docs[path], ...data }
    },
  })
  const query = (filters: Array<(doc: Doc) => boolean>) => ({
    where: (field: string, op: string, value: unknown) =>
      query([
        ...filters,
        (doc) => (op === 'in' ? (value as unknown[]).includes(doc[field]) : doc[field] === value),
      ]),
    get: async () => ({
      docs: Object.entries(docs)
        .filter(([path, doc]) => path.startsWith('childInvites/') && filters.every((f) => f(doc!)))
        .map(([path, doc]) => ({ data: () => doc, ref: ref(path) })),
    }),
  })
  return { getFirestore: () => ({ doc: ref, collection: () => query([]) }) }
})
vi.mock('../../../infrastructure/auth/rbac.js', () => ({
  requireOrgMember: async () => ({ role }),
}))

import { childInvitesRoute } from '../childInvites.routes.js'

const invite = (token: string, status: string, createdMs: number, extra: Doc = {}): Doc => ({
  token,
  orgId: 'o1',
  childId: 'c1',
  status,
  createdAt: { toMillis: () => createdMs },
  ...extra,
})

const URL = '/orgs/o1/children/c1/invite'

describe('inviting the parent of an existing child again', () => {
  let app: FastifyInstance

  beforeEach(async () => {
    role = 'org_admin'
    docs = { 'organizations/o1/children/c1': { name: 'Айдана' } }
    app = Fastify({ logger: false })
    app.addHook('preHandler', async (request) => {
      request.user = { uid: 'u1' } as typeof request.user
    })
    await app.register(childInvitesRoute)
    await app.ready()
  })

  afterEach(async () => {
    await app.close()
  })

  it('shows the unused link, not the one a disconnected parent once used', async () => {
    docs['childInvites/AAA'] = invite('AAA', 'claimed', 1_000)
    docs['childInvites/BBB'] = invite('BBB', 'pending', 2_000)

    const res = await app.inject({ method: 'GET', url: URL })

    expect(res.json().invite).toMatchObject({ token: 'BBB', status: 'pending' })
  })

  it('replaces unfinished links and keeps the phone the parent is checked against', async () => {
    docs['childInvites/OLD'] = invite('OLD', 'pending', 1_000, {
      contactPhone: '+996 555 000 111',
      groupLabel: 'Бабочки',
    })
    docs['childInvites/WAIT'] = invite('WAIT', 'pending_review', 500)
    docs['childInvites/USED'] = invite('USED', 'claimed', 100)

    const res = await app.inject({ method: 'POST', url: URL, payload: {} })

    expect(res.statusCode).toBe(200)
    expect(docs['childInvites/OLD']).toMatchObject({ status: 'revoked' })
    expect(docs['childInvites/WAIT']).toMatchObject({ status: 'revoked' })
    expect(docs['childInvites/USED']).toMatchObject({ status: 'claimed' })
    expect(docs[`childInvites/${res.json().token}`]).toMatchObject({
      status: 'pending',
      childId: 'c1',
      contactPhone: '+996 555 000 111',
      groupLabel: 'Бабочки',
    })
  })

  it('lets only an admin issue a link', async () => {
    role = 'specialist'

    const res = await app.inject({ method: 'POST', url: URL, payload: {} })

    expect(res.statusCode).toBe(403)
  })

  it('refuses while a parent is connected', async () => {
    docs['organizations/o1/children/c1'] = { parentUserId: 'p1', assigned: true }

    const res = await app.inject({ method: 'POST', url: URL, payload: {} })

    expect(res.statusCode).toBe(409)
  })
})
