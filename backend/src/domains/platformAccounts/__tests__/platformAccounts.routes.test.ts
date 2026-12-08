import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import Fastify from 'fastify'
import type { FastifyInstance } from 'fastify'

let isAdmin = true
const clearMetricsCache = vi.fn()
const added: Record<string, unknown>[] = []

interface FakeUser {
  uid: string
  email?: string
  phoneNumber?: string
  displayName?: string
  disabled: boolean
  customClaims?: Record<string, unknown>
  providerData: { providerId: string }[]
  metadata: { creationTime: string; lastSignInTime: string; lastRefreshTime?: string }
}
const fakeUser = (uid: string, extra: Partial<FakeUser> = {}): FakeUser => ({
  uid,
  email: `${uid}@mail.kg`,
  disabled: false,
  providerData: [{ providerId: 'password' }],
  metadata: {
    creationTime: 'Mon, 01 Dec 2026 06:00:00 GMT',
    lastSignInTime: 'Mon, 01 Dec 2026 06:00:00 GMT',
  },
  ...extra,
})
let users: FakeUser[] = []
let actions: Record<string, unknown>[] = []

const auth = {
  listUsers: vi.fn(async () => ({ users, pageToken: undefined })),
  getUser: vi.fn(async (uid: string) => {
    const u = users.find((x) => x.uid === uid)
    if (!u) throw new Error('auth/user-not-found')
    return u
  }),
  updateUser: vi.fn(async (uid: string, patch: { disabled: boolean }) => {
    const u = users.find((x) => x.uid === uid)
    if (u) u.disabled = patch.disabled
  }),
  revokeRefreshTokens: vi.fn(async () => undefined),
}
const db = {
  getAll: vi.fn(async (...refs: { id: string }[]) =>
    refs
      .filter((r) => typeof r.id === 'string')
      .map((r) => ({ data: () => (r.id === 'boss' ? { platformRole: 'platform_admin' } : {}) }))
  ),
  doc: (path: string) => ({ id: path.split('/')[1] }),
  collection: (name: string) => {
    if (name === 'organizations') {
      return {
        select: () => ({
          get: async () => ({
            docs: [{ data: () => ({ createdBy: 'owner', claimedBy: null }) }],
          }),
        }),
      }
    }
    return {
      add: vi.fn(async (doc: Record<string, unknown>) => {
        added.push(doc)
        return { id: 'a1' }
      }),
      where: (_f: string, _op: string, uid: string) => ({
        select: () => ({
          get: async () => ({
            docs: actions.filter((a) => a.uid === uid).map((a) => ({ data: () => a })),
          }),
        }),
      }),
    }
  },
}

vi.mock('../../../infrastructure/auth/rbac.js', () => ({
  requirePlatformAdmin: vi.fn(
    async (
      req: { user?: { uid: string } },
      reply: { code: (n: number) => { send: (b: unknown) => unknown } }
    ) => {
      if (!isAdmin)
        return reply.code(403).send({ error: 'Platform admin access required' }) as never
      req.user = { uid: 'admin1' }
    }
  ),
}))
vi.mock('../../../infrastructure/database/firebase.js', () => ({
  getFirestore: () => db,
  getAuth: () => auth,
}))
vi.mock('../../platformMetrics/platformMetrics.routes.js', () => ({
  clearMetricsCache: () => clearMetricsCache(),
}))

import { platformAccountsRoutes } from '../platformAccounts.routes.js'

describe('platform accounts routes', () => {
  let app: FastifyInstance

  beforeEach(async () => {
    isAdmin = true
    added.length = 0
    actions = []
    users = [
      fakeUser('p1', { email: 'Mom.Aida@gmail.com', phoneNumber: '+996555123456' }),
      fakeUser('owner', { displayName: 'Центр Альфа' }),
      fakeUser('boss'),
      fakeUser('admin1'),
      fakeUser('gone', { disabled: true }),
    ]
    vi.clearAllMocks()
    app = Fastify({ logger: false })
    await app.register(platformAccountsRoutes)
    await app.ready()
  })

  afterEach(async () => {
    await app.close()
  })

  it.each([
    ['GET', '/admin/accounts?q=mom'],
    ['GET', '/admin/accounts/blocked'],
    ['POST', '/admin/accounts/p1/block'],
    ['POST', '/admin/accounts/p1/unblock'],
  ] as const)('%s %s refuses anyone who is not a platform admin', async (method, url) => {
    isAdmin = false
    const res = await app.inject({
      method,
      url,
      payload: method === 'POST' ? { reason: 'спам' } : undefined,
    })
    expect(res.statusCode).toBe(403)
    expect(auth.updateUser).not.toHaveBeenCalled()
  })

  it('finds accounts by a part of the email, the phone or the name', async () => {
    const byEmail = await app.inject({ method: 'GET', url: '/admin/accounts?q=MOM.ai' })
    expect(byEmail.json().accounts.map((a: { uid: string }) => a.uid)).toEqual(['p1'])
    const byPhone = await app.inject({ method: 'GET', url: '/admin/accounts?q=555 123' })
    expect(byPhone.json().accounts[0]).toMatchObject({ uid: 'p1', phone: '+996555123456' })
    const byName = await app.inject({
      method: 'GET',
      url: `/admin/accounts?q=${encodeURIComponent('альфа')}`,
    })
    expect(byName.json().accounts[0]).toMatchObject({ uid: 'owner', ownedOrgs: 1, admin: false })
    const short = await app.inject({ method: 'GET', url: '/admin/accounts?q=ab' })
    expect(short.statusCode).toBe(400)
  })

  it('blocks with a reason: sign-in off, sessions revoked, written down, metrics read again', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/admin/accounts/p1/block',
      payload: { reason: '  фейковая   регистрация ' },
    })
    expect(res.statusCode).toBe(200)
    expect(res.json()).toMatchObject({ uid: 'p1', blocked: true })
    expect(auth.updateUser).toHaveBeenCalledWith('p1', { disabled: true })
    expect(auth.revokeRefreshTokens).toHaveBeenCalledWith('p1')
    expect(added[0]).toMatchObject({
      uid: 'p1',
      action: 'blocked',
      reason: 'фейковая регистрация',
      by: 'admin1',
    })
    expect(clearMetricsCache).toHaveBeenCalled()
  })

  it.each([
    ['p1', {}, 400], // no reason
    ['admin1', { reason: 'проверка' }, 409], // oneself
    ['boss', { reason: 'проверка' }, 409], // another platform admin
    ['nobody', { reason: 'проверка' }, 404],
    ['a/b', { reason: 'проверка' }, 404],
  ])('refuses to block %s', async (uid, payload, status) => {
    const res = await app.inject({
      method: 'POST',
      url: `/admin/accounts/${encodeURIComponent(uid)}/block`,
      payload,
    })
    expect(res.statusCode).toBe(status)
    expect(auth.updateUser).not.toHaveBeenCalled()
  })

  it('does nothing twice: blocking a blocked account writes nothing', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/admin/accounts/gone/block',
      payload: { reason: 'спам' },
    })
    expect(res.statusCode).toBe(200)
    expect(auth.updateUser).not.toHaveBeenCalled()
    expect(added).toHaveLength(0)
  })

  it('unblocks and writes it down', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/admin/accounts/gone/unblock',
      payload: {},
    })
    expect(res.statusCode).toBe(200)
    expect(res.json()).toMatchObject({ uid: 'gone', blocked: false })
    expect(auth.updateUser).toHaveBeenCalledWith('gone', { disabled: false })
    expect(added[0]).toMatchObject({ uid: 'gone', action: 'unblocked', reason: null })
  })

  it('lists blocked accounts with the reason of the last block', async () => {
    actions = [
      {
        uid: 'gone',
        action: 'blocked',
        reason: 'старая',
        by: 'admin1',
        at: { toDate: () => new Date('2026-11-01') },
      },
      {
        uid: 'gone',
        action: 'blocked',
        reason: 'спам',
        by: 'admin1',
        at: { toDate: () => new Date('2026-12-01') },
      },
      {
        uid: 'gone',
        action: 'unblocked',
        reason: null,
        by: 'admin1',
        at: { toDate: () => new Date('2026-11-15') },
      },
    ]
    const res = await app.inject({ method: 'GET', url: '/admin/accounts/blocked' })
    expect(res.json().accounts).toEqual([
      expect.objectContaining({ uid: 'gone', blocked: true, reason: 'спам', blockedBy: 'admin1' }),
    ])
  })
})
