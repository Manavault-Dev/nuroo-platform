import type { FastifyPluginAsync } from 'fastify'

import { requirePlatformAdmin } from '../../infrastructure/auth/rbac.js'
import { getFirestore } from '../../infrastructure/database/firebase.js'
import { computePulse, loadPulseInputs, type PulseReport } from './orgPulse.service.js'

const CACHE_TTL_MS = 5 * 60_000
const RATE_PULSE = { max: 30, timeWindow: '1 minute' }

const cache = new Map<number, { at: number; report: PulseReport }>()

/** Test hook: the cache is module-level. */
export function clearPulseCache(): void {
  cache.clear()
}

export const orgPulseRoute: FastifyPluginAsync = async (fastify) => {
  // GET /admin/pulse?days=7|30 — the founder's weekly health view (platform admin only).
  fastify.get<{ Querystring: { days?: '7' | '30'; refresh?: '1' } }>(
    '/admin/pulse',
    {
      preHandler: requirePlatformAdmin,
      config: { rateLimit: RATE_PULSE },
      schema: {
        tags: ['Organizations'],
        summary:
          'Platform pulse: organization health and the parent-invite funnel (platform admin only)',
        querystring: {
          type: 'object',
          properties: {
            days: { type: 'string', enum: ['7', '30'] },
            refresh: { type: 'string', enum: ['1'] },
          },
        },
      },
    },
    async (request, reply) => {
      const days = request.query.days === '30' ? 30 : 7
      const now = new Date()

      const cached = cache.get(days)
      if (cached && request.query.refresh !== '1' && now.getTime() - cached.at < CACHE_TTL_MS) {
        return cached.report
      }

      try {
        const inputs = await loadPulseInputs(getFirestore(), now, days)
        const report = computePulse(inputs, now, days)
        cache.set(days, { at: now.getTime(), report })
        return report
      } catch (error: unknown) {
        fastify.log.error({ err: error }, 'Failed to build pulse report')
        return reply.code(500).send({ error: 'Failed to build pulse report' })
      }
    }
  )
}
