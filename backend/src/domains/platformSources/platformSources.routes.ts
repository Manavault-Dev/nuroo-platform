import type { FastifyPluginAsync } from 'fastify'

import { config } from '../../config/index.js'
import { requirePlatformAdmin } from '../../infrastructure/auth/rbac.js'
import { dayOf, parseRange } from '../platformMetrics/days.js'
import { googleIdentity } from './googleAuth.js'
import { loadSources, type SourcesEnv } from './sources.js'
import type { SourcesReport } from './sources.types.js'

const CACHE_TTL_MS = 3 * 60 * 60_000
const MAX_CACHED = 8
const RATE_READ = { max: 20, timeWindow: '1 minute' }

const cache = new Map<string, { at: number; report: SourcesReport }>()

/** Test hook: the cache is module-level. */
export function clearSourcesCache(): void {
  cache.clear()
}

export interface SourcesRoutesOptions {
  /** replaceable in tests */
  env?: SourcesEnv
  load?: typeof loadSources
}

/**
 * Downloads and traffic sources from outside (stores, Amplitude, Search Console). Platform
 * admins only. The outside services are slow and some limit requests, so an answer is kept for
 * a few hours; `refresh=1` asks again.
 *   GET /admin/sources?from&to&refresh
 */
export const platformSourcesRoutes: FastifyPluginAsync<SourcesRoutesOptions> = async (
  fastify,
  options
) => {
  const load = options.load ?? loadSources
  fastify.get<{ Querystring: { from?: string; to?: string; refresh?: '1' } }>(
    '/admin/sources',
    {
      preHandler: requirePlatformAdmin,
      config: { rateLimit: RATE_READ },
      schema: {
        tags: ['System'],
        summary: 'Downloads and traffic sources from the stores, Amplitude and Search Console',
        querystring: {
          type: 'object',
          properties: {
            from: { type: 'string', maxLength: 10 },
            to: { type: 'string', maxLength: 10 },
            refresh: { type: 'string', enum: ['1'] },
          },
        },
      },
    },
    async (request, reply) => {
      const now = new Date()
      const parsed = parseRange(request.query.from, request.query.to, dayOf(now))
      if ('error' in parsed) {
        return reply.code(400).send({ error: parsed.error, code: 'INVALID_RANGE' })
      }
      const key = `${parsed.range.from}|${parsed.range.to}`
      const hit = cache.get(key)
      reply.header('Cache-Control', 'no-store')
      if (hit && request.query.refresh !== '1' && now.getTime() - hit.at < CACHE_TTL_MS) {
        return hit.report
      }
      const report = await load(parsed.range, { env: options.env ?? config, now })
      // A source that is not set up, or failed, is not kept: fixing it shows up at once.
      const settled = [report.appStore, report.googlePlay, report.web, report.searchConsole].every(
        (s) => s.status === 'ok'
      )
      if (settled) {
        if (cache.size >= MAX_CACHED) cache.clear()
        cache.set(key, { at: now.getTime(), report })
      }
      return report
    }
  )

  fastify.get(
    '/admin/sources/identity',
    {
      preHandler: requirePlatformAdmin,
      config: { rateLimit: RATE_READ },
      schema: {
        tags: ['System'],
        summary:
          'The Google account the server acts as: the one to invite to Play Console and Search Console',
      },
    },
    async (_request, reply) => {
      reply.header('Cache-Control', 'no-store')
      return { email: await googleIdentity() }
    }
  )
}
