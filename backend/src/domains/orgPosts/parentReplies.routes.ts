import type { FastifyPluginAsync, FastifyReply } from 'fastify'

import { getFirestore } from '../../infrastructure/database/firebase.js'
import { parentDisplayNames } from './orgPosts.engagement.js'
import { MAX_REPLY_LENGTH, addReply, listReplies, markThreadRead } from './orgPosts.replies.js'
import {
  canParentSee,
  getParentChildIds,
  makeParentContext,
  postsPath,
} from './orgPosts.service.js'
import { notifyReply } from './replyNotify.js'

/**
 * A family writes to the organization about a post, privately.
 * Same gate as reading the post: not for you → it does not exist.
 */

const errorResponseSchema = {
  type: 'object',
  required: ['error'],
  additionalProperties: true,
  properties: { error: { type: 'string' }, code: { type: 'string' } },
} as const

const messageSchema = {
  type: 'object',
  additionalProperties: true,
  properties: {
    id: { type: 'string' },
    from: { type: 'string' },
    authorName: { type: 'string' },
    body: { type: 'string' },
    createdAt: { type: 'string' },
  },
} as const

export const parentRepliesRoute: FastifyPluginAsync = async (fastify) => {
  const params = {
    type: 'object',
    required: ['orgId', 'postId'],
    properties: { orgId: { type: 'string' }, postId: { type: 'string' } },
  } as const

  /** Resolves the caller as a connected parent who may see the post, else answers. */
  const gate = async (
    request: { user?: { uid: string } },
    reply: FastifyReply,
    orgId: string,
    postId: string
  ): Promise<string | null> => {
    if (!request.user) {
      reply.code(401).send({ error: 'Unauthorized' })
      return null
    }
    const db = getFirestore()
    const childIds = await getParentChildIds(db, orgId, request.user.uid)
    if (childIds.length === 0) {
      reply
        .code(403)
        .send({ error: 'You are not connected to this organization', code: 'NOT_CONNECTED' })
      return null
    }
    const snap = await db.doc(`${postsPath(orgId)}/${postId}`).get()
    const ctx = makeParentContext(request.user.uid, childIds)
    if (!snap.exists || !(await canParentSee(db, orgId, snap.data()!, ctx))) {
      reply.code(404).send({ error: 'Post not found', code: 'POST_NOT_FOUND' })
      return null
    }
    return request.user.uid
  }

  // ── POST /orgs/:orgId/parent/feed/:postId/replies ──────────────────────────
  fastify.post<{ Params: { orgId: string; postId: string }; Body: { body: string } }>(
    '/orgs/:orgId/parent/feed/:postId/replies',
    {
      config: { rateLimit: { max: 20, timeWindow: '1 minute' } },
      schema: {
        tags: ['Parent communication'],
        summary: 'Write a private reply to the organization about a post',
        params,
        body: {
          type: 'object',
          required: ['body'],
          additionalProperties: false,
          properties: { body: { type: 'string', maxLength: MAX_REPLY_LENGTH * 2 } },
        },
        response: {
          201: messageSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const { orgId, postId } = request.params
      const uid = await gate(request, reply, orgId, postId)
      if (!uid) return

      const body = request.body.body.trim()
      if (!body || body.length > MAX_REPLY_LENGTH) {
        return reply.code(400).send({
          error: `Write between 1 and ${MAX_REPLY_LENGTH} characters`,
          code: 'INVALID_REPLY',
        })
      }

      const db = getFirestore()
      const names = await parentDisplayNames(db, orgId, [uid])
      const message = await addReply(db, {
        orgId,
        postId,
        parentUid: uid,
        from: 'parent',
        authorId: uid,
        authorName: names.get(uid) ?? '—',
        body,
      })
      if (!message) return reply.code(404).send({ error: 'Post not found', code: 'POST_NOT_FOUND' })

      void notifyReply(fastify.log, db, {
        orgId,
        postId,
        parentUid: uid,
        from: 'parent',
        senderUid: uid,
        messageId: message.id,
      })
      return reply.code(201).send(message)
    }
  )

  // ── GET /orgs/:orgId/parent/feed/:postId/replies ───────────────────────────
  fastify.get<{ Params: { orgId: string; postId: string } }>(
    '/orgs/:orgId/parent/feed/:postId/replies',
    {
      schema: {
        tags: ['Parent communication'],
        summary: 'Your private conversation with the organization about this post',
        params,
        response: {
          200: {
            type: 'object',
            required: ['messages'],
            properties: { messages: { type: 'array', items: messageSchema } },
          },
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const { orgId, postId } = request.params
      const uid = await gate(request, reply, orgId, postId)
      if (!uid) return
      reply.header('Cache-Control', 'private, no-store')
      return { messages: await listReplies(getFirestore(), orgId, postId, uid) }
    }
  )

  // ── POST /orgs/:orgId/parent/feed/:postId/replies/read ─────────────────────
  fastify.post<{ Params: { orgId: string; postId: string } }>(
    '/orgs/:orgId/parent/feed/:postId/replies/read',
    {
      config: { rateLimit: { max: 60, timeWindow: '1 minute' } },
      schema: {
        tags: ['Parent communication'],
        summary: 'Mark the organization’s answers as read',
        params,
        response: {
          200: { type: 'object', properties: { ok: { type: 'boolean' } } },
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const { orgId, postId } = request.params
      const uid = await gate(request, reply, orgId, postId)
      if (!uid) return
      await markThreadRead(getFirestore(), orgId, postId, uid, 'parent')
      return { ok: true }
    }
  )
}
