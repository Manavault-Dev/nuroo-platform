import type { FastifyPluginAsync } from 'fastify'
import { getFirestore } from '../../../infrastructure/database/firebase.js'
import { memberBranchScope, requireOrgMember } from '../../../infrastructure/auth/rbac.js'
import { writeAudit } from '../../../infrastructure/audit/audit.js'
import { readBody } from '../../expenses/expenseHttp.js'
import { visibleChildren } from '../../finance/attendanceBoard.js'
import { todayInOrgTime } from '../invoiceReport.js'
import { clearVacation, setVacation } from './boardService.js'
import { vacationSchema } from './vacation.js'

const errorSchema = {
  type: 'object',
  required: ['error'],
  additionalProperties: true,
  properties: { error: { type: 'string' }, code: { type: 'string' } },
} as const

const childParams = {
  type: 'object',
  required: ['orgId', 'childId'],
  properties: { orgId: { type: 'string' }, childId: { type: 'string' } },
} as const

const WRITE_LIMIT = { rateLimit: { max: 60, timeWindow: '1 minute' } } as const

export const vacationRoutes: FastifyPluginAsync = async (fastify) => {
  /** The member, if they may touch this child: an admin, or a specialist for a child of theirs. */
  async function allowed(
    request: Parameters<typeof requireOrgMember>[0],
    reply: Parameters<typeof requireOrgMember>[1],
    orgId: string,
    childId: string
  ) {
    const member = await requireOrgMember(request, reply, orgId)
    if (reply.sent) return null
    if (!['org_admin', 'specialist'].includes(member.role)) {
      reply.code(403).send({ error: 'Only admins and specialists can do this', code: 'FORBIDDEN' })
      return null
    }
    const children = await visibleChildren(getFirestore(), orgId, member, memberBranchScope(member))
    if (!children.has(childId)) {
      reply.code(404).send({ error: 'Child not found', code: 'CHILD_NOT_FOUND' })
      return null
    }
    return { member, child: children.get(childId)! }
  }

  // ── PUT /orgs/:orgId/children/:childId/vacation — the child is away ──
  fastify.put<{ Params: { orgId: string; childId: string }; Body: unknown }>(
    '/orgs/:orgId/children/:childId/vacation',
    {
      config: WRITE_LIMIT,
      schema: {
        tags: ['Attendance'],
        summary: 'Put a child on vacation: not expected, and months fully away are not charged',
        params: childParams,
        response: { 400: errorSchema, 401: errorSchema, 403: errorSchema, 404: errorSchema },
      },
    },
    async (request, reply) => {
      const { orgId, childId } = request.params
      const who = await allowed(request, reply, orgId, childId)
      if (!who) return
      const body = readBody(vacationSchema, request.body, reply)
      if (!body) return

      const db = getFirestore()
      const vacation = {
        from: body.from,
        to: body.to,
        reason: body.reason,
        note: body.note || null,
      }
      const result = await setVacation(
        db,
        orgId,
        childId,
        vacation,
        who.member.uid,
        todayInOrgTime()
      )
      if (result.ok === false) {
        return reply.code(404).send({ error: 'Child not found', code: 'CHILD_NOT_FOUND' })
      }
      writeAudit({
        db,
        orgId,
        entityType: 'child',
        entityId: childId,
        action: 'child.vacation_set',
        actorId: who.member.uid,
        actorRole: who.member.role === 'org_admin' ? 'org_admin' : 'specialist',
        before: who.child.vacation ? { ...who.child.vacation } : undefined,
        after: { ...vacation, zeroed: result.zeroed, kept: result.kept },
      })
      return { ok: true, vacation, zeroed: result.zeroed, kept: result.kept }
    }
  )

  // ── DELETE /orgs/:orgId/children/:childId/vacation — the child is back ──
  fastify.delete<{ Params: { orgId: string; childId: string } }>(
    '/orgs/:orgId/children/:childId/vacation',
    {
      config: WRITE_LIMIT,
      schema: {
        tags: ['Attendance'],
        summary: 'Take a child off vacation',
        params: childParams,
        response: { 401: errorSchema, 403: errorSchema, 404: errorSchema },
      },
    },
    async (request, reply) => {
      const { orgId, childId } = request.params
      const who = await allowed(request, reply, orgId, childId)
      if (!who) return
      const db = getFirestore()
      if (!(await clearVacation(db, orgId, childId))) {
        return reply.code(404).send({ error: 'Child not found', code: 'CHILD_NOT_FOUND' })
      }
      writeAudit({
        db,
        orgId,
        entityType: 'child',
        entityId: childId,
        action: 'child.vacation_cleared',
        actorId: who.member.uid,
        actorRole: who.member.role === 'org_admin' ? 'org_admin' : 'specialist',
        before: who.child.vacation ? { ...who.child.vacation } : undefined,
      })
      return { ok: true }
    }
  )
}
