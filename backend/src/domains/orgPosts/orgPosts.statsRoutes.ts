import type { FastifyPluginAsync } from 'fastify'

import { getFirestore } from '../../infrastructure/database/firebase.js'
import { requireOrgMember } from '../../infrastructure/auth/rbac.js'
import { postsPath } from './orgPosts.service.js'
import { parseMonthStart, summarizePosts } from './orgPosts.stats.js'

/** GET /orgs/:orgId/posts/stats — the numbers over the news feed (see orgPosts.stats.ts). */
export const orgPostsStatsRoute: FastifyPluginAsync = async (fastify) => {
  fastify.get<{ Params: { orgId: string }; Querystring: { monthStart?: string } }>(
    '/orgs/:orgId/posts/stats',
    {
      schema: {
        tags: ['Parent communication'],
        summary:
          'How many posts the centre has published: feed total, this month, by kind, archive',
        params: {
          type: 'object',
          required: ['orgId'],
          properties: { orgId: { type: 'string' } },
        },
        querystring: {
          type: 'object',
          additionalProperties: true,
          properties: { monthStart: { type: 'string' } },
        },
      },
    },
    async (request, reply) => {
      const { orgId } = request.params
      await requireOrgMember(request, reply, orgId)
      if (reply.sent) return

      // The numbers change the moment someone publishes, deletes or archives.
      reply.header('Cache-Control', 'no-store')
      const now = new Date()
      const snap = await getFirestore().collection(postsPath(orgId)).get()
      return {
        ok: true,
        ...summarizePosts(
          snap.docs.map((d) => d.data()),
          now,
          parseMonthStart(request.query.monthStart, now)
        ),
      }
    }
  )
}
