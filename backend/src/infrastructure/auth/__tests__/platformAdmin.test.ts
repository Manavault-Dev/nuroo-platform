/**
 * requirePlatformAdmin — which proofs of "this is a Nuroo platform admin" are accepted.
 * Runs against a real Fastify reply so the 403 body/shape is what clients receive.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import Fastify from 'fastify'
import type { FastifyInstance } from 'fastify'

vi.mock('../../../config/index.js', () => ({
  config: { PLATFORM_ADMIN_SECRET: 'server-secret' },
}))

let userDocs: Record<string, Record<string, unknown> | undefined> = {}
let firestoreFails = false

vi.mock('../../database/firebase.js', () => ({
  getFirestore: vi.fn(() => ({
    doc: vi.fn((path: string) => ({
      get: vi.fn(async () => {
        if (firestoreFails) throw new Error('firestore unavailable')
        const data = userDocs[path]
        return { exists: data !== undefined, data: () => data }
      }),
    })),
  })),
}))

import { requirePlatformAdmin } from '../rbac.js'

async function buildApp(user: { uid: string; claims?: Record<string, unknown> } | null) {
  const app = Fastify({ logger: false })
  app.addHook('onRequest', async (request) => {
    ;(request as unknown as { user: unknown }).user = user
  })
  app.get('/admin-only', async (request, reply) => {
    await requirePlatformAdmin(request, reply)
    if (reply.sent) return
    return { ok: true }
  })
  await app.ready()
  return app
}

describe('requirePlatformAdmin', () => {
  let app: FastifyInstance | undefined

  beforeEach(() => {
    userDocs = {}
    firestoreFails = false
  })

  afterEach(async () => {
    await app?.close()
    app = undefined
  })

  it('accepts the server-to-server key header', async () => {
    app = await buildApp(null)

    const res = await app.inject({
      method: 'GET',
      url: '/admin-only',
      headers: { 'x-platform-admin-key': 'server-secret' },
    })

    expect(res.statusCode).toBe(200)
  })

  it('accepts the platform_admin custom claim', async () => {
    app = await buildApp({ uid: 'u1', claims: { platform_admin: true } })

    expect((await app.inject({ method: 'GET', url: '/admin-only' })).statusCode).toBe(200)
  })

  it('accepts the superAdmin claim that the set-super-admin script sets', async () => {
    app = await buildApp({ uid: 'u1', claims: { superAdmin: true } })

    expect((await app.inject({ method: 'GET', url: '/admin-only' })).statusCode).toBe(200)
  })

  it('accepts the users/{uid}.platformRole flag that the admin UI already trusts', async () => {
    userDocs['users/u1'] = { platformRole: 'platform_admin' }
    app = await buildApp({ uid: 'u1', claims: {} })

    expect((await app.inject({ method: 'GET', url: '/admin-only' })).statusCode).toBe(200)
  })

  it.each([
    ['an ordinary user', { uid: 'u1', claims: {} }, {}],
    ['a claim that is not exactly true', { uid: 'u1', claims: { superAdmin: 'true' } }, {}],
    [
      'another platformRole value',
      { uid: 'u1', claims: {} },
      { 'users/u1': { platformRole: 'viewer' } },
    ],
    [
      "someone else's admin flag",
      { uid: 'u1', claims: {} },
      { 'users/u2': { platformRole: 'platform_admin' } },
    ],
    ['a wrong key header and no user', null, {}],
  ])('answers 403 for %s', async (_label, user, docs) => {
    userDocs = docs as typeof userDocs
    app = await buildApp(user)

    const res = await app.inject({
      method: 'GET',
      url: '/admin-only',
      headers: { 'x-platform-admin-key': 'wrong' },
    })

    expect(res.statusCode).toBe(403)
    expect(res.json()).toEqual({
      error: 'Platform admin access required',
      code: 'PLATFORM_ADMIN_REQUIRED',
    })
  })

  it('does not grant access when the Firestore lookup fails', async () => {
    userDocs['users/u1'] = { platformRole: 'platform_admin' }
    firestoreFails = true
    app = await buildApp({ uid: 'u1', claims: {} })

    expect((await app.inject({ method: 'GET', url: '/admin-only' })).statusCode).toBe(403)
  })
})
