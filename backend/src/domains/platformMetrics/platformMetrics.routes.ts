import type { FastifyPluginAsync, FastifyRequest } from 'fastify'

import { requirePlatformAdmin } from '../../infrastructure/auth/rbac.js'
import { getAuth, getFirestore } from '../../infrastructure/database/firebase.js'
import { isExportLang } from '../payments/invoiceReport.js'
import { addDays, dayOf, parseRange, type DayRange } from './days.js'
import { activitySince, computeMetrics, type MetricsInputs } from './metrics.js'
import { loadMetricsInputs, saveTestConfig } from './metricsLoader.js'
import { computePeople, type PeopleReport } from './people.js'
import { loadPeopleExtras } from './peopleLoader.js'
import { buildPeopleWorkbook } from './peopleReport.js'
import { buildMetricsWorkbook } from './report.js'
import { computeRevenue, parseRevenueInput } from './revenue.js'
import {
  createRevenueEntry,
  deleteRevenueEntry,
  loadOrgOptions,
  loadRevenueEntries,
  updateRevenueEntry,
} from './revenueStore.js'

const CACHE_TTL_MS = 5 * 60_000
const RATE_READ = { max: 30, timeWindow: '1 minute' }
const RATE_WRITE = { max: 60, timeWindow: '1 minute' }
const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const ID_RE = /^[A-Za-z0-9_-]{1,128}$/
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}$/
const MAX_MARKED = 500

/** The hand-made test lists, cleaned; null when the body is not two lists of the right things. */
export function parseTestConfig(body: unknown): { orgIds: string[]; emails: string[] } | null {
  if (!body || typeof body !== 'object') return null
  const { orgIds, emails } = body as Record<string, unknown>
  if (!Array.isArray(orgIds) || !Array.isArray(emails)) return null
  if (orgIds.length > MAX_MARKED || emails.length > MAX_MARKED) return null
  const ids = orgIds.map((v) => String(v).trim())
  const mails = emails.map((v) => String(v).trim().toLowerCase())
  if (!ids.every((v) => ID_RE.test(v)) || !mails.every((v) => EMAIL_RE.test(v))) return null
  return { orgIds: [...new Set(ids)], emails: [...new Set(mails)] }
}

/** By the first day of activity read: a few ranges in use at a time. */
const cache = new Map<string, { at: number; inputs: MetricsInputs }>()
const MAX_CACHED = 8

/** Test hook: the cache is module-level. */
export function clearMetricsCache(): void {
  cache.clear()
}

async function metricsInputs(now: Date, range: DayRange, refresh: boolean) {
  const since = activitySince(range, dayOf(now))
  const hit = cache.get(since)
  if (hit && !refresh && now.getTime() - hit.at < CACHE_TTL_MS) return hit.inputs
  const inputs = await loadMetricsInputs(getFirestore(), getAuth(), now, since)
  if (cache.size >= MAX_CACHED) cache.clear()
  cache.set(since, { at: now.getTime(), inputs })
  return inputs
}

async function revenueFor(range: DayRange, today: string) {
  const db = getFirestore()
  const orgs = await loadOrgOptions(db)
  const entries = await loadRevenueEntries(db, orgs)
  return { report: computeRevenue(entries, range, today), orgs }
}

/** Who uses Nuroo: accounts and organizations, from the same cached read as the metrics. */
async function peopleReport(now: Date, refresh: boolean): Promise<PeopleReport> {
  const today = dayOf(now)
  // The last 30 days of activity is always inside what the metrics read.
  const inputs = await metricsInputs(now, { from: addDays(today, -29), to: today }, refresh)
  const extras = await loadPeopleExtras(getFirestore())
  return computePeople(inputs, extras, now)
}

/** The one who acted, for the ledger's audit fields. */
const actorOf = (request: FastifyRequest): string => request.user?.uid ?? 'platform-admin-key'

interface RangeQuery {
  from?: string
  to?: string
  refresh?: '1'
  lang?: string
}

const rangeQuerySchema = {
  type: 'object',
  properties: {
    from: { type: 'string', maxLength: 10 },
    to: { type: 'string', maxLength: 10 },
    refresh: { type: 'string', enum: ['1'] },
    lang: { type: 'string', enum: ['ru', 'en'] },
  },
}
const idParamsSchema = {
  type: 'object',
  required: ['id'],
  properties: { id: { type: 'string', maxLength: 128 } },
}

/**
 * The founder's numbers and the revenue ledger. Platform admins only.
 *   GET    /admin/metrics?from&to       sign-ups, activity, retention, growth
 *   GET    /admin/revenue?from&to       money received, MRR, the ledger, and the organizations
 *   POST   /admin/revenue               write down a payment received outside Finik
 *   PUT    /admin/revenue/:id           correct one
 *   DELETE /admin/revenue/:id           remove one (kept, hidden from reports)
 *   GET    /admin/report?from&to&lang   all of it as an .xlsx workbook
 *   GET    /admin/people                every account and organization, and the summaries by country and device
 *   GET    /admin/people.xlsx           the same as a workbook
 *   PUT    /admin/test-accounts         organizations and emails to count as test, by hand
 */
export const platformMetricsRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.get<{ Querystring: RangeQuery }>(
    '/admin/metrics',
    {
      preHandler: requirePlatformAdmin,
      config: { rateLimit: RATE_READ },
      schema: {
        tags: ['System'],
        summary: 'Sign-ups, activity, retention and growth (platform admin only)',
        querystring: rangeQuerySchema,
      },
    },
    async (request, reply) => {
      const now = new Date()
      const parsed = parseRange(request.query.from, request.query.to, dayOf(now))
      if ('error' in parsed)
        return reply.code(400).send({ error: parsed.error, code: 'INVALID_RANGE' })
      try {
        const inputs = await metricsInputs(now, parsed.range, request.query.refresh === '1')
        return computeMetrics(inputs, parsed.range, now)
      } catch (error: unknown) {
        fastify.log.error({ err: error }, 'Failed to build platform metrics')
        return reply.code(500).send({ error: 'Failed to build platform metrics' })
      }
    }
  )

  fastify.get<{ Querystring: RangeQuery }>(
    '/admin/revenue',
    {
      preHandler: requirePlatformAdmin,
      config: { rateLimit: RATE_READ },
      schema: {
        tags: ['System'],
        summary: 'Revenue received, MRR and the ledger (platform admin only)',
        querystring: rangeQuerySchema,
      },
    },
    async (request, reply) => {
      const today = dayOf(new Date())
      const parsed = parseRange(request.query.from, request.query.to, today)
      if ('error' in parsed)
        return reply.code(400).send({ error: parsed.error, code: 'INVALID_RANGE' })
      try {
        return await revenueFor(parsed.range, today)
      } catch (error: unknown) {
        fastify.log.error({ err: error }, 'Failed to build the revenue report')
        return reply.code(500).send({ error: 'Failed to build the revenue report' })
      }
    }
  )

  fastify.post(
    '/admin/revenue',
    {
      preHandler: requirePlatformAdmin,
      config: { rateLimit: RATE_WRITE },
      schema: { tags: ['System'], summary: 'Record a payment received (platform admin only)' },
    },
    async (request, reply) => {
      const parsed = parseRevenueInput(request.body, dayOf(new Date()))
      if ('error' in parsed)
        return reply.code(400).send({ error: parsed.error, code: 'INVALID_ENTRY' })
      const db = getFirestore()
      const orgs = await loadOrgOptions(db)
      if (parsed.value.orgId && !orgs.some((o) => o.id === parsed.value.orgId)) {
        return reply.code(404).send({ error: 'Organization not found', code: 'ORG_NOT_FOUND' })
      }
      const id = await createRevenueEntry(db, parsed.value, orgs, actorOf(request))
      fastify.log.info({ event: 'platform_revenue_recorded', id }, 'Revenue entry recorded')
      return reply.code(201).send({ id })
    }
  )

  fastify.put<{ Params: { id: string } }>(
    '/admin/revenue/:id',
    {
      preHandler: requirePlatformAdmin,
      config: { rateLimit: RATE_WRITE },
      schema: {
        tags: ['System'],
        summary: 'Correct a recorded payment (platform admin only)',
        params: idParamsSchema,
      },
    },
    async (request, reply) => {
      const { id } = request.params
      if (!ID_RE.test(id)) return reply.code(404).send({ error: 'Entry not found' })
      const parsed = parseRevenueInput(request.body, dayOf(new Date()))
      if ('error' in parsed)
        return reply.code(400).send({ error: parsed.error, code: 'INVALID_ENTRY' })
      const db = getFirestore()
      const orgs = await loadOrgOptions(db)
      if (parsed.value.orgId && !orgs.some((o) => o.id === parsed.value.orgId)) {
        return reply.code(404).send({ error: 'Organization not found', code: 'ORG_NOT_FOUND' })
      }
      const updated = await updateRevenueEntry(db, id, parsed.value, orgs, actorOf(request))
      if (!updated) return reply.code(404).send({ error: 'Entry not found' })
      return { id }
    }
  )

  fastify.delete<{ Params: { id: string } }>(
    '/admin/revenue/:id',
    {
      preHandler: requirePlatformAdmin,
      config: { rateLimit: RATE_WRITE },
      schema: {
        tags: ['System'],
        summary: 'Remove a recorded payment from reports (platform admin only)',
        params: idParamsSchema,
      },
    },
    async (request, reply) => {
      const { id } = request.params
      if (!ID_RE.test(id)) return reply.code(404).send({ error: 'Entry not found' })
      const removed = await deleteRevenueEntry(getFirestore(), id, actorOf(request))
      if (!removed) return reply.code(404).send({ error: 'Entry not found' })
      fastify.log.info({ event: 'platform_revenue_removed', id }, 'Revenue entry removed')
      return { id }
    }
  )

  fastify.put(
    '/admin/test-accounts',
    {
      preHandler: requirePlatformAdmin,
      config: { rateLimit: RATE_WRITE },
      schema: {
        tags: ['System'],
        summary: 'Organizations and emails counted as test in the metrics (platform admin only)',
      },
    },
    async (request, reply) => {
      const config = parseTestConfig(request.body)
      if (!config) {
        return reply.code(400).send({
          error: 'orgIds and emails must be lists of ids and emails',
          code: 'INVALID_LIST',
        })
      }
      await saveTestConfig(getFirestore(), config, actorOf(request))
      clearMetricsCache()
      return config
    }
  )

  fastify.get<{ Querystring: RangeQuery }>(
    '/admin/report',
    {
      preHandler: requirePlatformAdmin,
      config: { rateLimit: RATE_READ },
      schema: {
        tags: ['System'],
        summary: 'Metrics and revenue of a period as an .xlsx workbook (platform admin only)',
        querystring: rangeQuerySchema,
      },
    },
    async (request, reply) => {
      const now = new Date()
      const today = dayOf(now)
      const parsed = parseRange(request.query.from, request.query.to, today)
      if ('error' in parsed)
        return reply.code(400).send({ error: parsed.error, code: 'INVALID_RANGE' })
      const lang = isExportLang(request.query.lang) ? request.query.lang : 'ru'
      try {
        const [inputs, revenue] = await Promise.all([
          metricsInputs(now, parsed.range, false),
          revenueFor(parsed.range, today),
        ])
        const metrics = computeMetrics(inputs, parsed.range, now)
        const { from, to } = parsed.range
        return reply
          .header('Cache-Control', 'no-store')
          .header('Content-Type', XLSX_TYPE)
          .header('Content-Disposition', `attachment; filename="nuroo-report_${from}_${to}.xlsx"`)
          .send(buildMetricsWorkbook(metrics, revenue.report, lang))
      } catch (error: unknown) {
        fastify.log.error({ err: error }, 'Failed to build the platform report')
        return reply.code(500).send({ error: 'Failed to build the platform report' })
      }
    }
  )

  fastify.get<{ Querystring: { refresh?: '1' } }>(
    '/admin/people',
    {
      preHandler: requirePlatformAdmin,
      config: { rateLimit: RATE_READ },
      schema: {
        tags: ['System'],
        summary:
          'Every account and organization, with country, device and stage (platform admin only)',
        querystring: { type: 'object', properties: { refresh: { type: 'string', enum: ['1'] } } },
      },
    },
    async (request, reply) => {
      try {
        reply.header('Cache-Control', 'no-store')
        return await peopleReport(new Date(), request.query.refresh === '1')
      } catch (error: unknown) {
        fastify.log.error({ err: error }, 'Failed to build the people report')
        return reply.code(500).send({ error: 'Failed to build the people report' })
      }
    }
  )

  fastify.get(
    '/admin/people.xlsx',
    {
      preHandler: requirePlatformAdmin,
      config: { rateLimit: RATE_READ },
      schema: {
        tags: ['System'],
        summary: 'Every account and organization as an .xlsx workbook (platform admin only)',
      },
    },
    async (request, reply) => {
      const now = new Date()
      try {
        const report = await peopleReport(now, false)
        return reply
          .header('Cache-Control', 'no-store')
          .header('Content-Type', XLSX_TYPE)
          .header('Content-Disposition', `attachment; filename="nuroo-people_${dayOf(now)}.xlsx"`)
          .send(buildPeopleWorkbook(report))
      } catch (error: unknown) {
        fastify.log.error({ err: error }, 'Failed to build the people workbook')
        return reply.code(500).send({ error: 'Failed to build the people workbook' })
      }
    }
  )
}
