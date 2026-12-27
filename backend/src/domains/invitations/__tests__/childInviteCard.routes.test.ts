/**
 * The invite card in a child's profile: an administrator or a specialist can get the parent a
 * link, and a new one at any time, without deleting and re-adding the child.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import Fastify from 'fastify'
import type { FastifyInstance } from 'fastify'

type Doc = Record<string, unknown>
let docs: Record<string, Doc> = {}
let access: 'ok' | 'denied' = 'ok'

vi.mock('firebase-admin', () => ({
  default: {
    firestore: {
      Timestamp: { now: () => ({ __now: true }) },
      FieldValue: { increment: (n: number) => ({ __increment: n }) },
    },
  },
}))

vi.mock('../../../infrastructure/database/firebase.js', () => {
  const query = (filters: Array<[string, string, unknown]>) => ({
    where: (field: string, op: string, value: unknown) => query([...filters, [field, op, value]]),
    get: async () => ({
      docs: Object.entries(docs)
        .filter(([path]) => path.startsWith('childInvites/'))
        .filter(([, data]) =>
          filters.every(([field, op, value]) =>
            op === 'in' ? (value as unknown[]).includes(data[field]) : data[field] === value
          )
        )
        .map(([path, data]) => ({
          data: () => data,
          ref: {
            update: async (patch: Doc) => {
              docs[path] = { ...docs[path], ...patch }
            },
          },
        })),
    }),
  })
  return {
    getFirestore: () => ({
      collection: () => query([]),
      doc: (path: string) => ({
        get: async () => ({ exists: docs[path] !== undefined, data: () => docs[path] }),
        set: async (data: Doc) => {
          docs[path] = data
        },
        update: async (patch: Doc) => {
          docs[path] = { ...docs[path], ...patch }
        },
      }),
    }),
  }
})

vi.mock('../../../infrastructure/auth/rbac.js', () => ({
  requireOrgMember: vi.fn(),
  requireChildAccess: vi.fn(
    async (
      request: { params: { childId: string } },
      reply: { code: (n: number) => { send: (b: unknown) => void } }
    ) => {
      if (access === 'denied') return reply.code(403).send({ error: 'Not allowed' }) as never
      return request.params.childId
    }
  ),
}))

import { childInvitesRoute } from '../childInvites.routes.js'

const invitesOf = (status: string) =>
  Object.values(docs).filter((d) => d.token && d.status === status) as Doc[]

describe('invite card in the child profile', () => {
  let app: FastifyInstance

  beforeEach(async () => {
    access = 'ok'
    docs = {
      'organizations/o1/children/c1': { name: 'Айдана', assigned: true },
    }
    app = Fastify({ logger: false })
    app.addHook('onRequest', async (request) => {
      ;(request as unknown as { user: { uid: string } }).user = { uid: 'staff1' }
    })
    await app.register(childInvitesRoute)
    await app.ready()
  })

  afterEach(async () => {
    await app.close()
  })

  const create = (body: object = {}) =>
    app.inject({ method: 'POST', url: '/orgs/o1/children/c1/invite', payload: body })
  const read = () => app.inject({ method: 'GET', url: '/orgs/o1/children/c1/invite' })

  it('gives a link to whoever works with the child, administrator or specialist alike', async () => {
    const res = await create()
    expect(res.statusCode).toBe(200)
    expect(res.json().link).toMatch(/^https:\/\/usenuroo\.com\/join\//)
    expect(invitesOf('pending')).toHaveLength(1)
    expect(invitesOf('pending')[0]).toMatchObject({
      orgId: 'o1',
      childId: 'c1',
      createdBy: 'staff1',
    })
  })

  it('refuses someone with no access to the child (another branch, not a member)', async () => {
    access = 'denied'
    expect((await create()).statusCode).toBe(403)
    expect((await read()).statusCode).toBe(403)
    expect(invitesOf('pending')).toHaveLength(0)
  })

  it('a new link replaces the old one, which stops working', async () => {
    const first = (await create()).json().token as string
    const second = (await create()).json().token as string

    expect(second).not.toBe(first)
    expect(docs[`childInvites/${first}`].status).toBe('revoked')
    expect(docs[`childInvites/${second}`].status).toBe('pending')
    expect(invitesOf('pending')).toHaveLength(1)
  })

  it('keeps what the old link asked of the parent, so a new link is no way around it', async () => {
    await create({ contactPhone: '+996555123456', expectedParentName: 'Айгуль' })
    const second = (await create()).json().token as string

    expect(docs[`childInvites/${second}`]).toMatchObject({
      contactPhone: '+996555123456',
      expectedParentName: 'Айгуль',
    })
  })

  it('does not invite a child whose parent is already connected', async () => {
    docs['organizations/o1/children/c1'] = { name: 'Айдана', assigned: true, parentUserId: 'p1' }
    const res = await create()
    expect(res.statusCode).toBe(409)
    expect(invitesOf('pending')).toHaveLength(0)
  })

  it('reads the open link, and says the parent is not connected', async () => {
    await create()
    const body = (await read()).json()
    expect(body.connected).toBe(false)
    expect(body.invite.status).toBe('pending')
  })

  it('ignores an old used invite once the parent was disconnected', async () => {
    docs['childInvites/OLD'] = { token: 'OLD', orgId: 'o1', childId: 'c1', status: 'claimed' }
    // the parent was disconnected: the child has no parent any more
    expect((await read()).json()).toMatchObject({ connected: false, invite: null })

    // a new link is then the one shown, not the old used one
    const fresh = (await create()).json().token as string
    expect((await read()).json().invite.token).toBe(fresh)
  })

  it('shows the used invite while the parent is connected', async () => {
    docs['organizations/o1/children/c1'] = { name: 'Айдана', assigned: true, parentUserId: 'p1' }
    docs['childInvites/OLD'] = { token: 'OLD', orgId: 'o1', childId: 'c1', status: 'claimed' }
    const body = (await read()).json()
    expect(body.connected).toBe(true)
    expect(body.invite.status).toBe('claimed')
  })

  it('puts a claim that waits for an answer before an open link', async () => {
    docs['childInvites/A'] = { token: 'A', orgId: 'o1', childId: 'c1', status: 'pending' }
    docs['childInvites/B'] = { token: 'B', orgId: 'o1', childId: 'c1', status: 'pending_review' }
    expect((await read()).json().invite.token).toBe('B')
  })
})
