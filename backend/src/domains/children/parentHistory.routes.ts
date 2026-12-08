/**
 * The parent's side of the archive (see parentHistory.ts): the centres their children left,
 * and the history of each child there, to read.
 *
 *   GET /parent/history                              the past centres and the children
 *   GET /parent/history/:orgId/children/:childId     notes, attendance and payments of that time
 */
import type { FastifyPluginAsync } from 'fastify'

import { getFirestore } from '../../infrastructure/database/firebase.js'
import { childHistory, listParentHistory } from './parentHistory.service.js'

const ID_RE = /^[A-Za-z0-9_-]{1,128}$/

export const parentHistoryRoute: FastifyPluginAsync = async (fastify) => {
  fastify.get(
    '/parent/history',
    {
      schema: {
        tags: ['Parents'],
        summary: "The centres the parent's children left (archive), to read",
      },
    },
    async (request, reply) => {
      if (!request.user) return reply.code(401).send({ error: 'Unauthorized' })
      const centres = await listParentHistory(getFirestore(), request.user.uid)
      return { centres }
    }
  )

  fastify.get<{ Params: { orgId: string; childId: string } }>(
    '/parent/history/:orgId/children/:childId',
    {
      schema: {
        tags: ['Parents'],
        summary: "A child's time at a centre it left: notes, attendance, payments",
        params: {
          type: 'object',
          required: ['orgId', 'childId'],
          properties: { orgId: { type: 'string' }, childId: { type: 'string' } },
        },
      },
    },
    async (request, reply) => {
      if (!request.user) return reply.code(401).send({ error: 'Unauthorized' })
      const { orgId, childId } = request.params
      const history =
        ID_RE.test(orgId) && ID_RE.test(childId)
          ? await childHistory(getFirestore(), request.user.uid, orgId, childId)
          : null
      // someone else's child looks the same as one that does not exist
      if (!history) return reply.code(404).send({ error: 'Not found', code: 'NOT_FOUND' })
      return history
    }
  )
}
