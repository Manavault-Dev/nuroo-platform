import type { FastifyPluginAsync } from 'fastify'

import { getFirestore } from '../../infrastructure/database/firebase.js'
import { requireOrgMember } from '../../infrastructure/auth/rbac.js'
import { cleanCounts, parentDisplayNames } from './orgPosts.engagement.js'
import { postsPath, resolveRecipients, type PostAudience } from './orgPosts.service.js'

const errorResponseSchema = {
  type: 'object',
  required: ['error'],
  additionalProperties: true,
  properties: { error: { type: 'string' }, code: { type: 'string' } },
} as const

const toIso = (v: unknown): string | null => {
  const d =
    v instanceof Date
      ? v
      : typeof (v as { toDate?: () => Date })?.toDate === 'function'
        ? (v as { toDate: () => Date }).toDate()
        : null
  return d && !Number.isNaN(d.getTime()) ? d.toISOString() : null
}

/**
 * Who has seen a post and who has reacted — for the organization only.
 * Admins see every post; a specialist sees it for posts they wrote.
 */
export const staffEngagementRoute: FastifyPluginAsync = async (fastify) => {
  fastify.get<{ Params: { orgId: string; postId: string } }>(
    '/orgs/:orgId/posts/:postId/engagement',
    {
      schema: {
        tags: ['Parent communication'],
        summary: 'Who has seen this post, who has not, and who reacted (staff)',
        params: {
          type: 'object',
          required: ['orgId', 'postId'],
          properties: { orgId: { type: 'string' }, postId: { type: 'string' } },
        },
        response: {
          200: { type: 'object', additionalProperties: true },
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const { orgId, postId } = request.params
      const member = await requireOrgMember(request, reply, orgId)
      if (reply.sent) return

      const db = getFirestore()
      const postSnap = await db.doc(`${postsPath(orgId)}/${postId}`).get()
      const post = postSnap.data()
      if (!postSnap.exists || post?.deletedAt) {
        return reply.code(404).send({ error: 'Post not found', code: 'POST_NOT_FOUND' })
      }
      if (member.role !== 'org_admin' && post?.authorId !== request.user!.uid) {
        return reply
          .code(403)
          .send({ error: 'You can only see this for your own posts', code: 'NOT_YOUR_POST' })
      }

      const [recipients, viewsSnap, reactionsSnap] = await Promise.all([
        resolveRecipients(db, orgId, post!.audience as PostAudience),
        db.collection(`${postsPath(orgId)}/${postId}/views`).get(),
        db.collection(`${postsPath(orgId)}/${postId}/reactions`).get(),
      ])

      const seenAt = new Map(viewsSnap.docs.map((d) => [d.id, toIso(d.data().at)]))
      const reacted = reactionsSnap.docs.map((d) => ({
        uid: d.id,
        type: d.data().type as string,
        at: toIso(d.data().at),
      }))

      const everyone = [...new Set([...recipients, ...seenAt.keys(), ...reacted.map((r) => r.uid)])]
      const names = await parentDisplayNames(db, orgId, everyone)
      const nameOf = (uid: string) => names.get(uid) ?? '—'

      reply.header('Cache-Control', 'private, no-store')
      return {
        recipients: recipients.length,
        seen: [...seenAt.entries()]
          .map(([uid, at]) => ({ uid, name: nameOf(uid), at }))
          .sort((a, b) => (a.at ?? '').localeCompare(b.at ?? '')),
        notSeen: recipients
          .filter((uid) => !seenAt.has(uid))
          .map((uid) => ({ uid, name: nameOf(uid) }))
          .sort((a, b) => a.name.localeCompare(b.name)),
        reactions: reacted.map((r) => ({ ...r, name: nameOf(r.uid) })),
        counts: cleanCounts(post!.reactionCounts),
      }
    }
  )
}
