/**
 * The children of a group.
 *
 *   GET    /orgs/:orgId/groups/:groupId/candidates           the centre's children to choose from
 *   POST   /orgs/:orgId/groups/:groupId/children             { childIds, ownerId? } add them
 *   DELETE /orgs/:orgId/groups/:groupId/children/:childId    take one out (?ownerId=)
 *
 * A child joins with or without a parent connected; the parent gets the group's news and
 * homework from the day they connect. The specialist who runs the group changes it, and any
 * administrator of the centre (naming the owner with `ownerId`).
 *
 * The older family routes (`/parents`) stay for the web pages still open from before; they
 * now put the family's children in the group, and take them out.
 */
import type { FastifyPluginAsync } from 'fastify'

import { writeAudit } from '../../infrastructure/audit/audit.js'
import {
  childrenNotAvailable,
  listGroupCandidates,
  requireManagedGroup,
  type ManagedGroup,
} from './groupMembers.js'
import { addChildrenToGroup, childIdsOfGroup, removeChildFromGroup } from './groupRoster.js'
import { getChildIdsForParent } from './groups.service.js'

const MAX_AT_ONCE = 100
const ID = '^[A-Za-z0-9_-]{1,128}$'
const WRITE_LIMIT = { rateLimit: { max: 60, timeWindow: '1 minute' } }

const groupParams = {
  type: 'object',
  required: ['orgId', 'groupId'],
  properties: { orgId: { type: 'string' }, groupId: { type: 'string' } },
} as const

const ownerQuery = {
  type: 'object',
  additionalProperties: false,
  properties: { ownerId: { type: 'string', pattern: ID } },
} as const

const errorSchema = {
  type: 'object',
  required: ['error'],
  additionalProperties: true,
  properties: { error: { type: 'string' }, code: { type: 'string' } },
} as const

const errors = { 400: errorSchema, 401: errorSchema, 403: errorSchema, 404: errorSchema }

function audit(
  managed: ManagedGroup,
  orgId: string,
  groupId: string,
  action: 'group.children_added' | 'group.child_removed',
  after: Record<string, unknown>
) {
  writeAudit({
    db: managed.db,
    orgId,
    entityType: 'group',
    entityId: groupId,
    action,
    actorId: managed.uid,
    actorRole: managed.isAdmin ? 'org_admin' : 'specialist',
    after: { ownerId: managed.ownerId, ...after },
  })
}

export const groupMembersRoute: FastifyPluginAsync = async (fastify) => {
  fastify.get<{ Params: { orgId: string; groupId: string }; Querystring: { ownerId?: string } }>(
    '/orgs/:orgId/groups/:groupId/candidates',
    {
      schema: {
        tags: ['Groups'],
        summary: "The centre's children that can be put in this group (those in it marked)",
        params: groupParams,
        querystring: ownerQuery,
        response: {
          200: {
            type: 'object',
            required: ['children'],
            properties: {
              children: {
                type: 'array',
                items: {
                  type: 'object',
                  required: ['childId', 'name', 'inGroup'],
                  properties: {
                    childId: { type: 'string' },
                    name: { type: 'string' },
                    age: { type: ['number', 'null'] },
                    parentName: { type: ['string', 'null'] },
                    inGroup: { type: 'boolean' },
                  },
                },
              },
            },
          },
          ...errors,
        },
      },
    },
    async (request, reply) => {
      const { orgId, groupId } = request.params
      const managed = await requireManagedGroup(
        request,
        reply,
        orgId,
        groupId,
        request.query.ownerId
      )
      if (!managed) return
      reply.header('Cache-Control', 'private, no-store')
      return { children: await listGroupCandidates(managed, orgId, groupId) }
    }
  )

  fastify.post<{
    Params: { orgId: string; groupId: string }
    Body: { childIds: string[]; ownerId?: string }
  }>(
    '/orgs/:orgId/groups/:groupId/children',
    {
      config: WRITE_LIMIT,
      schema: {
        tags: ['Groups'],
        summary: 'Put children of the centre in a group (with or without a connected parent)',
        params: groupParams,
        body: {
          type: 'object',
          required: ['childIds'],
          additionalProperties: false,
          properties: {
            childIds: {
              type: 'array',
              minItems: 1,
              maxItems: MAX_AT_ONCE,
              items: { type: 'string', pattern: ID },
            },
            ownerId: { type: 'string', pattern: ID },
          },
        },
        response: {
          200: {
            type: 'object',
            required: ['ok', 'added'],
            properties: { ok: { type: 'boolean' }, added: { type: 'number' } },
          },
          422: errorSchema,
          ...errors,
        },
      },
    },
    async (request, reply) => {
      const { orgId, groupId } = request.params
      const managed = await requireManagedGroup(
        request,
        reply,
        orgId,
        groupId,
        request.body.ownerId
      )
      if (!managed) return
      const childIds = [...new Set(request.body.childIds)]
      const refused = await childrenNotAvailable(managed, orgId, childIds)
      if (refused.length > 0) {
        return reply.code(422).send({
          error: 'Only children on the centre’s roster (in your branch) can join a group',
          code: 'CHILDREN_NOT_AVAILABLE',
          childIds: refused,
        })
      }
      const added = await addChildrenToGroup(
        managed.db,
        managed.ownerId,
        groupId,
        childIds,
        managed.uid
      )
      if (added > 0) audit(managed, orgId, groupId, 'group.children_added', { childIds, added })
      return { ok: true, added }
    }
  )

  fastify.delete<{
    Params: { orgId: string; groupId: string; childId: string }
    Querystring: { ownerId?: string }
  }>(
    '/orgs/:orgId/groups/:groupId/children/:childId',
    {
      config: WRITE_LIMIT,
      schema: {
        tags: ['Groups'],
        summary: 'Take a child out of a group (it stays at the centre)',
        params: {
          type: 'object',
          required: ['orgId', 'groupId', 'childId'],
          properties: {
            orgId: { type: 'string' },
            groupId: { type: 'string' },
            childId: { type: 'string', pattern: ID },
          },
        },
        querystring: ownerQuery,
        response: {
          200: {
            type: 'object',
            required: ['ok', 'removed'],
            properties: { ok: { type: 'boolean' }, removed: { type: 'boolean' } },
          },
          ...errors,
        },
      },
    },
    async (request, reply) => {
      const { orgId, groupId, childId } = request.params
      const managed = await requireManagedGroup(
        request,
        reply,
        orgId,
        groupId,
        request.query.ownerId
      )
      if (!managed) return
      const removed = await removeChildFromGroup(managed.db, managed.ownerId, groupId, childId)
      if (removed) audit(managed, orgId, groupId, 'group.child_removed', { childId })
      return { ok: true, removed }
    }
  )

  // ── Older family routes, for pages open from before ──────────────────────────

  fastify.post<{
    Params: { orgId: string; groupId: string }
    Body: { parentUserId: string; childIds?: string[]; ownerId?: string }
  }>(
    '/orgs/:orgId/groups/:groupId/parents',
    {
      config: WRITE_LIMIT,
      schema: {
        tags: ['Groups'],
        deprecated: true,
        summary: "Put a family's children in a group (use POST …/children)",
        params: groupParams,
        body: {
          type: 'object',
          required: ['parentUserId'],
          properties: {
            parentUserId: { type: 'string', pattern: ID },
            childIds: {
              type: 'array',
              maxItems: MAX_AT_ONCE,
              items: { type: 'string', pattern: ID },
            },
            ownerId: { type: 'string', pattern: ID },
          },
        },
        response: { 422: errorSchema, ...errors },
      },
    },
    async (request, reply) => {
      const { orgId, groupId } = request.params
      const managed = await requireManagedGroup(
        request,
        reply,
        orgId,
        groupId,
        request.body.ownerId
      )
      if (!managed) return
      const family = await getChildIdsForParent(managed.db, orgId, request.body.parentUserId)
      const childIds = request.body.childIds?.length
        ? request.body.childIds.filter((id) => family.includes(id))
        : family
      const refused = await childrenNotAvailable(managed, orgId, childIds)
      const ok = childIds.filter((id) => !refused.includes(id))
      if (ok.length === 0) {
        return reply.code(404).send({ error: 'Parent is not linked to this organization' })
      }
      const added = await addChildrenToGroup(managed.db, managed.ownerId, groupId, ok, managed.uid)
      if (added > 0) audit(managed, orgId, groupId, 'group.children_added', { childIds: ok, added })
      return { ok: true, message: 'Parent added to group successfully' }
    }
  )

  fastify.delete<{ Params: { orgId: string; groupId: string; parentUserId: string } }>(
    '/orgs/:orgId/groups/:groupId/parents/:parentUserId',
    {
      config: WRITE_LIMIT,
      schema: {
        tags: ['Groups'],
        deprecated: true,
        summary: "Take a family's children out of a group (use DELETE …/children/:childId)",
        params: {
          type: 'object',
          required: ['orgId', 'groupId', 'parentUserId'],
          properties: {
            orgId: { type: 'string' },
            groupId: { type: 'string' },
            parentUserId: { type: 'string', pattern: ID },
          },
        },
        response: errors,
      },
    },
    async (request, reply) => {
      const { orgId, groupId, parentUserId } = request.params
      const managed = await requireManagedGroup(request, reply, orgId, groupId, undefined)
      if (!managed) return
      const family = new Set(await getChildIdsForParent(managed.db, orgId, parentUserId))
      const members = await childIdsOfGroup(managed.db, managed.ownerId, groupId, managed.group)
      for (const childId of members.filter((id) => family.has(id))) {
        if (await removeChildFromGroup(managed.db, managed.ownerId, groupId, childId)) {
          audit(managed, orgId, groupId, 'group.child_removed', { childId })
        }
      }
      return { ok: true, message: 'Parent removed from group successfully' }
    }
  )
}
