import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod'
import { getFirestore } from '../../infrastructure/database/firebase.js'
import { memberBranchScope, requireOrgMember } from '../../infrastructure/auth/rbac.js'
import { readBody } from '../expenses/expenseHttp.js'
import { checkOrgHasFeature } from '../payments/planLimits.js'
import { isDay, todayInOrgTime } from '../payments/invoiceReport.js'
import { notifyAbsence } from './absenceNotify.js'
import { loadAttendanceBoard, saveAttendanceDay, type SaveStatus } from './attendanceBoard.js'

const errorSchema = {
  type: 'object',
  required: ['error'],
  additionalProperties: true,
  properties: { error: { type: 'string' }, code: { type: 'string' } },
} as const

const orgParams = {
  type: 'object',
  required: ['orgId'],
  properties: { orgId: { type: 'string' } },
} as const

const saveSchema = z
  .object({
    date: z
      .string()
      .refine(isDay, { message: 'date must be written as YYYY-MM-DD' })
      .refine((d) => d >= '2000-01-01', { message: 'date is too far in the past' }),
    entries: z
      .array(
        z
          .object({
            childId: z.string().min(1).max(128),
            status: z.enum(['present', 'absent', 'late', 'none']),
          })
          .strict()
      )
      .min(1)
      .max(500),
  })
  .strict()

export const attendanceBoardRoutes: FastifyPluginAsync = async (fastify) => {
  // ── GET /orgs/:orgId/attendance/board — the groups of a day, with who is here ──
  fastify.get<{ Params: { orgId: string }; Querystring: { date?: string } }>(
    '/orgs/:orgId/attendance/board',
    {
      schema: {
        tags: ['Attendance'],
        summary: 'The groups of a day with each child present, absent, late, away or not marked',
        params: orgParams,
        response: { 400: errorSchema, 401: errorSchema, 403: errorSchema },
      },
    },
    async (request, reply) => {
      const { orgId } = request.params
      const member = await requireOrgMember(request, reply, orgId)
      if (reply.sent) return
      if (!['org_admin', 'specialist'].includes(member.role)) {
        return reply
          .code(403)
          .send({ error: 'Only admins and specialists can see attendance', code: 'FORBIDDEN' })
      }
      const feature = await checkOrgHasFeature(orgId, 'attendance')
      if (!feature.ok) {
        return reply.code(403).send({ error: feature.error, code: 'UPGRADE_REQUIRED' })
      }

      const today = todayInOrgTime()
      const date = request.query.date ?? today
      if (!isDay(date)) {
        return reply.code(400).send({ error: 'date must be YYYY-MM-DD', code: 'INVALID_DATE' })
      }
      const groups = await loadAttendanceBoard(
        getFirestore(),
        orgId,
        member,
        memberBranchScope(member),
        date
      )
      return { ok: true, date, today, groups }
    }
  )

  // ── PUT /orgs/:orgId/attendance/day — save a whole group for a day ──
  fastify.put<{ Params: { orgId: string }; Body: unknown }>(
    '/orgs/:orgId/attendance/day',
    {
      config: { rateLimit: { max: 60, timeWindow: '1 minute' } },
      schema: {
        tags: ['Attendance'],
        summary: 'Save the attendance of many children for one day (status none takes a mark back)',
        params: orgParams,
        response: { 400: errorSchema, 401: errorSchema, 403: errorSchema },
      },
    },
    async (request, reply) => {
      const { orgId } = request.params
      const member = await requireOrgMember(request, reply, orgId)
      if (reply.sent) return
      if (!['org_admin', 'specialist'].includes(member.role)) {
        return reply
          .code(403)
          .send({ error: 'Only admins and specialists can mark attendance', code: 'FORBIDDEN' })
      }
      const feature = await checkOrgHasFeature(orgId, 'attendance')
      if (!feature.ok) {
        return reply.code(403).send({ error: feature.error, code: 'UPGRADE_REQUIRED' })
      }
      const body = readBody(saveSchema, request.body, reply)
      if (!body) return
      if (body.date > todayInOrgTime()) {
        return reply
          .code(400)
          .send({ error: 'Attendance cannot be marked for a future day', code: 'DATE_IN_FUTURE' })
      }

      const result = await saveAttendanceDay(
        getFirestore(),
        orgId,
        member,
        memberBranchScope(member),
        body.date,
        body.entries as Array<{ childId: string; status: SaveStatus }>
      )
      if (result.ok === false) {
        return reply.code(403).send({
          error: 'Some of these children are not yours to mark',
          code: 'CHILD_NOT_ALLOWED',
          childIds: result.childIds,
        })
      }
      void notifyAbsence(getFirestore(), orgId, body.date, result.newlyAbsent)
      return { ok: true, saved: result.saved }
    }
  )
}
