import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify'

import { getFirestore } from '../../infrastructure/database/firebase.js'
import { REACTION_TYPES, markSeen, setReaction, type ReactionType } from './orgPosts.engagement.js'
import {
  canParentSee,
  getParentChildIds,
  makeParentContext,
  postsPath,
  type ParentContext,
} from './orgPosts.service.js'

/**
 * A parent responds to a post: a reaction, and "I have seen it".
 * Same gate as reading the post — if it is not for you, it does not exist.
 */

const errorResponseSchema = {
  type: 'object',
  required: ['error'],
  additionalProperties: true,
  properties: { error: { type: 'string' }, code: { type: 'string' } },
} as const

const reactionResponse = {
  type: 'object',
  required: ['ok', 'reactions', 'mine'],
  properties: {
    ok: { type: 'boolean' },
    reactions: { type: 'object', additionalProperties: true },
    mine: { type: ['string', 'null'] },
  },
} as const

async function parentContext(
  request: FastifyRequest,
  reply: FastifyReply,
  orgId: string
): Promise<ParentContext | null> {
  if (!request.user) {
    reply.code(401).send({ error: 'Unauthorized' })
    return null
  }
  const childIds = await getParentChildIds(getFirestore(), orgId, request.user.uid)
  if (childIds.length === 0) {
    reply
      .code(403)
      .send({ error: 'You are not connected to this organization', code: 'NOT_CONNECTED' })
    return null
  }
  return makeParentContext(request.user.uid, childIds)
}

export const parentEngagementRoute: FastifyPluginAsync = async (fastify) => {
  const postParams = {
    type: 'object',
    required: ['orgId', 'postId'],
    properties: { orgId: { type: 'string' }, postId: { type: 'string' } },
  } as const

  /** The post, if this parent may see it; otherwise answers 404 and returns null. */
  const visiblePost = async (
    ctx: ParentContext,
    reply: FastifyReply,
    orgId: string,
    postId: string
  ) => {
    const db = getFirestore()
    const snap = await db.doc(`${postsPath(orgId)}/${postId}`).get()
    if (!snap.exists || !(await canParentSee(db, orgId, snap.data()!, ctx))) {
      reply.code(404).send({ error: 'Post not found', code: 'POST_NOT_FOUND' })
      return null
    }
    return snap
  }

  // ── PUT /orgs/:orgId/parent/feed/:postId/reaction ──────────────────────────
  fastify.put<{ Params: { orgId: string; postId: string }; Body: { type: ReactionType } }>(
    '/orgs/:orgId/parent/feed/:postId/reaction',
    {
      config: { rateLimit: { max: 120, timeWindow: '1 minute' } },
      schema: {
        tags: ['Parent communication'],
        summary: 'React to a news item (one reaction per parent; this replaces the previous one)',
        params: postParams,
        body: {
          type: 'object',
          required: ['type'],
          additionalProperties: false,
          properties: { type: { type: 'string', enum: [...REACTION_TYPES] } },
        },
        response: {
          200: reactionResponse,
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const { orgId, postId } = request.params
      const ctx = await parentContext(request, reply, orgId)
      if (!ctx) return
      if (!(await visiblePost(ctx, reply, orgId, postId))) return

      const { counts, mine } = await setReaction(
        getFirestore(),
        orgId,
        postId,
        ctx.uid,
        request.body.type
      )
      reply.header('Cache-Control', 'private, no-store')
      return { ok: true, reactions: counts, mine }
    }
  )

  // ── DELETE /orgs/:orgId/parent/feed/:postId/reaction ───────────────────────
  fastify.delete<{ Params: { orgId: string; postId: string } }>(
    '/orgs/:orgId/parent/feed/:postId/reaction',
    {
      config: { rateLimit: { max: 120, timeWindow: '1 minute' } },
      schema: {
        tags: ['Parent communication'],
        summary: 'Take back your reaction',
        params: postParams,
        response: {
          200: reactionResponse,
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const { orgId, postId } = request.params
      const ctx = await parentContext(request, reply, orgId)
      if (!ctx) return
      if (!(await visiblePost(ctx, reply, orgId, postId))) return

      const { counts, mine } = await setReaction(getFirestore(), orgId, postId, ctx.uid, null)
      reply.header('Cache-Control', 'private, no-store')
      return { ok: true, reactions: counts, mine }
    }
  )

  // ── POST /orgs/:orgId/parent/feed/seen ─────────────────────────────────────
  // The app reports which posts the parent actually looked at. Posts that are
  // not for this parent are skipped without a word — nothing is revealed.
  fastify.post<{ Params: { orgId: string }; Body: { postIds: string[] } }>(
    '/orgs/:orgId/parent/feed/seen',
    {
      config: { rateLimit: { max: 60, timeWindow: '1 minute' } },
      schema: {
        tags: ['Parent communication'],
        summary: 'Report that these news items were seen',
        params: { type: 'object', required: ['orgId'], properties: { orgId: { type: 'string' } } },
        body: {
          type: 'object',
          required: ['postIds'],
          additionalProperties: false,
          properties: {
            postIds: {
              type: 'array',
              minItems: 1,
              maxItems: 50,
              items: { type: 'string', minLength: 1, maxLength: 128 },
            },
          },
        },
        response: {
          200: {
            type: 'object',
            required: ['ok', 'recorded'],
            properties: { ok: { type: 'boolean' }, recorded: { type: 'integer' } },
          },
          401: errorResponseSchema,
          403: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const { orgId } = request.params
      const ctx = await parentContext(request, reply, orgId)
      if (!ctx) return

      const db = getFirestore()
      const ids = [...new Set(request.body.postIds)]
      const results = await Promise.all(
        ids.map(async (postId) => {
          const snap = await db.doc(`${postsPath(orgId)}/${postId}`).get()
          if (!snap.exists || !(await canParentSee(db, orgId, snap.data()!, ctx))) return false
          return markSeen(db, orgId, postId, ctx.uid)
        })
      )
      return { ok: true, recorded: results.filter(Boolean).length }
    }
  )
}
