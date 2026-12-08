/**
 * The children's archive (see childArchive.ts). Administrators only, inside their branch.
 *
 *   GET  /orgs/:orgId/children/archived            who left, why, when, and what they still owe
 *   POST /orgs/:orgId/children/:childId/archive    { reason, leftOn, note? }
 *   POST /orgs/:orgId/children/:childId/restore    back on the roster, with the parent and groups
 *   POST /orgs/:orgId/children/archived/delete     { childIds } delete the chosen ones for good
 */
import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify'

import { memberBranchScope, requireOrgMember } from '../../infrastructure/auth/rbac.js'
import { getFirestore } from '../../infrastructure/database/firebase.js'
import { checkOrgCanAddChild } from '../payments/planLimits.js'
import { todayInOrgTime } from '../payments/invoiceReport.js'
import { parseArchiveInput } from './childArchive.js'
import { archiveChild, listArchivedChildren, restoreChild } from './childArchive.service.js'
import { MAX_DELETE_AT_ONCE, deleteArchivedChildren } from './childDelete.service.js'
import { COLLECTIONS } from './children.service.js'

const WRITE_RATE_LIMIT = { rateLimit: { max: 60, timeWindow: '1 minute' } }
const ID_RE = /^[A-Za-z0-9_-]{1,128}$/

const orgParams = {
  type: 'object',
  required: ['orgId'],
  properties: { orgId: { type: 'string' } },
} as const
const childParams = {
  type: 'object',
  required: ['orgId', 'childId'],
  properties: { orgId: { type: 'string' }, childId: { type: 'string' } },
} as const

type ChildRoute = FastifyRequest<{ Params: { orgId: string; childId: string } }>

/** The administrator, or null once the request has been answered. */
async function requireAdmin(request: FastifyRequest, reply: FastifyReply, orgId: string) {
  const member = await requireOrgMember(request, reply, orgId)
  if (reply.sent) return null
  if (member.role !== 'org_admin') {
    reply.code(403).send({ error: 'Архивом управляют администраторы центра', code: 'FORBIDDEN' })
    return null
  }
  return member
}

/** The child, when it is inside the administrator's branch; otherwise answered with 404. */
async function requireChildInScope(
  request: ChildRoute,
  reply: FastifyReply,
  branchScope: string | null
): Promise<boolean> {
  const { orgId, childId } = request.params
  if (!ID_RE.test(childId)) {
    reply.code(404).send({ error: 'Ребёнок не найден', code: 'NOT_FOUND' })
    return false
  }
  const snap = await getFirestore()
    .doc(`${COLLECTIONS.ORG_CHILDREN(orgId)}/${childId}`)
    .get()
  if (!snap.exists || (branchScope && (snap.data()?.branchId ?? null) !== branchScope)) {
    reply.code(404).send({ error: 'Ребёнок не найден', code: 'NOT_FOUND' })
    return false
  }
  return true
}

export const childArchiveRoute: FastifyPluginAsync = async (fastify) => {
  fastify.get<{ Params: { orgId: string } }>(
    '/orgs/:orgId/children/archived',
    {
      schema: {
        tags: ['Children'],
        summary: 'Children in the archive (administrators)',
        params: orgParams,
      },
    },
    async (request, reply) => {
      const member = await requireAdmin(request, reply, request.params.orgId)
      if (!member) return
      const children = await listArchivedChildren(
        getFirestore(),
        request.params.orgId,
        memberBranchScope(member)
      )
      return { children }
    }
  )

  fastify.post<{ Params: { orgId: string }; Body: { childIds: string[] } }>(
    '/orgs/:orgId/children/archived/delete',
    {
      config: { rateLimit: { max: 10, timeWindow: '1 minute' } },
      schema: {
        tags: ['Children'],
        summary:
          'Delete chosen children from the archive for good (their charges and payments stay)',
        params: orgParams,
        body: {
          type: 'object',
          required: ['childIds'],
          additionalProperties: false,
          properties: {
            childIds: {
              type: 'array',
              minItems: 1,
              maxItems: MAX_DELETE_AT_ONCE,
              items: { type: 'string', pattern: '^[A-Za-z0-9_-]{1,128}$' },
            },
          },
        },
      },
    },
    async (request, reply) => {
      const { orgId } = request.params
      const member = await requireAdmin(request, reply, orgId)
      if (!member) return
      return deleteArchivedChildren(
        getFirestore(),
        orgId,
        request.body.childIds,
        memberBranchScope(member),
        member.uid
      )
    }
  )

  fastify.post<{ Params: { orgId: string; childId: string }; Body: unknown }>(
    '/orgs/:orgId/children/:childId/archive',
    {
      config: WRITE_RATE_LIMIT,
      schema: {
        tags: ['Children'],
        summary: 'Move a child to the archive: off the roster and the billing, history kept',
        params: childParams,
      },
    },
    async (request, reply) => {
      const { orgId, childId } = request.params
      const member = await requireAdmin(request, reply, orgId)
      if (!member) return
      if (!(await requireChildInScope(request, reply, memberBranchScope(member)))) return
      const input = parseArchiveInput(request.body, todayInOrgTime())
      if ('error' in input) return reply.code(400).send({ error: input.error, code: input.code })

      const result = await archiveChild(getFirestore(), orgId, childId, input.value, member.uid)
      if ('code' in result) {
        return result.code === 'NOT_FOUND'
          ? reply.code(404).send({ error: 'Ребёнок не найден', code: result.code })
          : reply.code(409).send({ error: 'Ребёнок уже в архиве', code: result.code })
      }
      return { ok: true, childId, canceledCharges: result.canceledCharges, debt: result.debt }
    }
  )

  fastify.post<{ Params: { orgId: string; childId: string } }>(
    '/orgs/:orgId/children/:childId/restore',
    {
      config: WRITE_RATE_LIMIT,
      schema: {
        tags: ['Children'],
        summary: 'Bring a child back from the archive, with the parent and the groups',
        params: childParams,
      },
    },
    async (request, reply) => {
      const { orgId, childId } = request.params
      const member = await requireAdmin(request, reply, orgId)
      if (!member) return
      if (!(await requireChildInScope(request, reply, memberBranchScope(member)))) return
      const canAdd = await checkOrgCanAddChild(orgId)
      if (!canAdd.ok) {
        return reply
          .code(403)
          .send({ error: canAdd.error, code: 'PLAN_LIMIT', upgradeRequired: true })
      }

      const result = await restoreChild(getFirestore(), orgId, childId, member.uid)
      if ('code' in result) {
        return result.code === 'NOT_FOUND'
          ? reply.code(404).send({ error: 'Ребёнок не найден', code: result.code })
          : reply.code(409).send({ error: 'Ребёнок не в архиве', code: result.code })
      }
      return { ok: true, childId, ...result }
    }
  )
}
