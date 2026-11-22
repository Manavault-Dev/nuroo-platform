import type { FastifyReply, FastifyRequest } from 'fastify'

export const PRIVATE_CACHE_CONTROL = 'private, max-age=60, stale-while-revalidate=120'

/**
 * onSend hook: gives authenticated GET responses a short private cache.
 *
 * Browsers key their cache by URL, not by the Authorization header. Without
 * `Vary: Authorization`, a second user signing in on the same browser within
 * the cache window is served the first user's /me (and other) responses —
 * wrong profile and organizations, e.g. right after a new owner redeems a
 * handover code.
 *
 * Routes that set their own Cache-Control (public marketplace data, no-store
 * admin lists, /me) are left untouched.
 */
export function applyPrivateCacheHeaders(request: FastifyRequest, reply: FastifyReply): void {
  if (request.method !== 'GET') return
  if (reply.hasHeader('cache-control')) return
  if (!request.user) return // unauthenticated — no private cache hint needed

  reply.header('Cache-Control', PRIVATE_CACHE_CONTROL)

  const existing = reply.getHeader('vary')
  const current = Array.isArray(existing) ? existing.join(', ') : String(existing ?? '')
  if (!/(^|[\s,])authorization([\s,]|$)/i.test(current)) {
    reply.header('Vary', current ? `${current}, Authorization` : 'Authorization')
  }
}
