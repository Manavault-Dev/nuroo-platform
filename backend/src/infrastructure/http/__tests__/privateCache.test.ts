import { describe, it, expect } from 'vitest'
import Fastify from 'fastify'
import { applyPrivateCacheHeaders, PRIVATE_CACHE_CONTROL } from '../privateCache.js'

async function buildApp(opts: { authenticated: boolean }) {
  const app = Fastify()
  app.addHook('preHandler', async (request) => {
    if (opts.authenticated) {
      request.user = { uid: 'u1', email: 'u1@test.dev', claims: {} } as never
    }
  })
  app.addHook('onSend', async (request, reply) => {
    applyPrivateCacheHeaders(request, reply)
  })

  app.get('/plain', async () => ({ ok: true }))
  app.get('/with-origin-vary', async (_req, reply) => {
    reply.header('Vary', 'Origin')
    return { ok: true }
  })
  app.get('/with-own-cache', async (_req, reply) => {
    reply.header('Cache-Control', 'public, max-age=300')
    return { ok: true }
  })
  app.post('/write', async () => ({ ok: true }))
  await app.ready()
  return app
}

describe('applyPrivateCacheHeaders', () => {
  it('gives authenticated GETs a private cache that varies on Authorization', async () => {
    const app = await buildApp({ authenticated: true })
    const res = await app.inject({ method: 'GET', url: '/plain' })
    expect(res.headers['cache-control']).toBe(PRIVATE_CACHE_CONTROL)
    expect(String(res.headers['vary']).toLowerCase()).toContain('authorization')
  })

  it('keeps an existing Vary: Origin and appends Authorization', async () => {
    const app = await buildApp({ authenticated: true })
    const res = await app.inject({ method: 'GET', url: '/with-origin-vary' })
    const vary = String(res.headers['vary']).toLowerCase()
    expect(vary).toContain('origin')
    expect(vary).toContain('authorization')
  })

  it('does not add Authorization to Vary twice', async () => {
    const app = Fastify()
    app.addHook('preHandler', async (request) => {
      request.user = { uid: 'u1', claims: {} } as never
    })
    app.addHook('onSend', async (request, reply) => {
      applyPrivateCacheHeaders(request, reply)
    })
    app.get('/x', async (_req, reply) => {
      reply.header('Vary', 'Origin, Authorization')
      return {}
    })
    const res = await app.inject({ method: 'GET', url: '/x' })
    expect(String(res.headers['vary']).match(/authorization/gi)).toHaveLength(1)
  })

  it('leaves routes that set their own Cache-Control untouched', async () => {
    const app = await buildApp({ authenticated: true })
    const res = await app.inject({ method: 'GET', url: '/with-own-cache' })
    expect(res.headers['cache-control']).toBe('public, max-age=300')
    expect(res.headers['vary']).toBeUndefined()
  })

  it('adds nothing for unauthenticated requests', async () => {
    const app = await buildApp({ authenticated: false })
    const res = await app.inject({ method: 'GET', url: '/plain' })
    expect(res.headers['cache-control']).toBeUndefined()
    expect(res.headers['vary']).toBeUndefined()
  })

  it('never caches mutations', async () => {
    const app = await buildApp({ authenticated: true })
    const res = await app.inject({ method: 'POST', url: '/write' })
    expect(res.headers['cache-control']).toBeUndefined()
  })
})
