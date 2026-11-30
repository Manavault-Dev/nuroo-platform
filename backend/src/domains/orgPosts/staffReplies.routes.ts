import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify'

import { getFirestore } from '../../infrastructure/database/firebase.js'
import { requireOrgMember } from '../../infrastructure/auth/rbac.js'
import { parentDisplayNames } from './orgPosts.engagement.js'
import {
  MAX_REPLY_LENGTH,
  addReply,
  listReplies,
  listThreads,
  markThreadRead,
} from './orgPosts.replies.js'
import { authorName } from './orgPosts.routes.js'
import { postsPath } from './orgPosts.service.js'
import { notifyReply } from './replyNotify.js'

/**
 * The organization's side of private replies. Only admins and the post's
 * author can read or answer — other specialists never see these conversations.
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

export const staffRepliesRoute: FastifyPluginAsync = async (fastify) => {
  /** Admin or the post's author; answers 401/403/404 itself and returns null otherwise. */
  const gate = async (
    request: FastifyRequest,
    reply: FastifyReply,
    orgId: string,
    postId: string
  ): Promise<string | null> => {
    const member = await requireOrgMember(request, reply, orgId)
    if (reply.sent) return null
    const snap = await getFirestore()
      .doc(`${postsPath(orgId)}/${postId}`)
      .get()
    const post = snap.data()
    if (!snap.exists || post?.deletedAt) {
      reply.code(404).send({ error: 'Post not found', code: 'POST_NOT_FOUND' })
      return null
    }
    const uid = request.user!.uid
    if (member.role !== 'org_admin' && post?.authorId !== uid) {
      reply
        .code(403)
        .send({ error: 'You can only see replies to your own posts', code: 'NOT_YOUR_POST' })
      return null
    }
    return uid
  }

  // ── GET /orgs/:orgId/posts/:postId/threads ─────────────────────────────────
  fastify.get<{ Params: { orgId: string; postId: string } }>(
    '/orgs/:orgId/posts/:postId/threads',
    {
      schema: {
        tags: ['Parent communication'],
        summary: 'Families who replied to this post (staff)',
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
      if (!(await gate(request, reply, orgId, postId))) return
      const db = getFirestore()
      const threads = await listThreads(db, orgId, postId)
      const names = await parentDisplayNames(
        db,
        orgId,
        threads.map((t) => t.parentUid)
      )
      reply.header('Cache-Control', 'private, no-store')
      return { threads: threads.map((t) => ({ ...t, name: names.get(t.parentUid) ?? '—' })) }
    }
  )

  // ── GET /orgs/:orgId/posts/:postId/threads/:parentUid ──────────────────────
  fastify.get<{ Params: { orgId: string; postId: string; parentUid: string } }>(
    '/orgs/:orgId/posts/:postId/threads/:parentUid',
    {
      schema: {
        tags: ['Parent communication'],
        summary: 'One family’s conversation about this post (staff)',
        params: {
          type: 'object',
          required: ['orgId', 'postId', 'parentUid'],
          properties: {
            orgId: { type: 'string' },
            postId: { type: 'string' },
            parentUid: { type: 'string' },
          },
        },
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
      const { orgId, postId, parentUid } = request.params
      if (!(await gate(request, reply, orgId, postId))) return
      reply.header('Cache-Control', 'private, no-store')
      return { messages: await listReplies(getFirestore(), orgId, postId, parentUid) }
    }
  )

  // ── POST /orgs/:orgId/posts/:postId/threads/:parentUid/messages ────────────
  fastify.post<{
    Params: { orgId: string; postId: string; parentUid: string }
    Body: { body: string }
  }>(
    '/orgs/:orgId/posts/:postId/threads/:parentUid/messages',
    {
      config: { rateLimit: { max: 60, timeWindow: '1 minute' } },
      schema: {
        tags: ['Parent communication'],
        summary: 'Answer a family who wrote about this post (staff)',
        params: {
          type: 'object',
          required: ['orgId', 'postId', 'parentUid'],
          properties: {
            orgId: { type: 'string' },
            postId: { type: 'string' },
            parentUid: { type: 'string' },
          },
        },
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
      const { orgId, postId, parentUid } = request.params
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
      const name = await authorName(db, uid, request.user!.email?.split('@')[0] ?? 'Nuroo')
      const message = await addReply(db, {
        orgId,
        postId,
        parentUid,
        from: 'staff',
        authorId: uid,
        authorName: name,
        body,
      })
      // Staff can only answer a family that wrote first.
      if (!message) {
        return reply.code(404).send({ error: 'Conversation not found', code: 'THREAD_NOT_FOUND' })
      }

      void notifyReply(fastify.log, db, {
        orgId,
        postId,
        parentUid,
        from: 'staff',
        senderUid: uid,
        messageId: message.id,
      })
      return reply.code(201).send(message)
    }
  )

  // ── POST /orgs/:orgId/posts/:postId/threads/:parentUid/read ────────────────
  fastify.post<{ Params: { orgId: string; postId: string; parentUid: string } }>(
    '/orgs/:orgId/posts/:postId/threads/:parentUid/read',
    {
      schema: {
        tags: ['Parent communication'],
        summary: 'Mark a family’s messages as read (staff)',
        params: {
          type: 'object',
          required: ['orgId', 'postId', 'parentUid'],
          properties: {
            orgId: { type: 'string' },
            postId: { type: 'string' },
            parentUid: { type: 'string' },
          },
        },
        response: {
          200: { type: 'object', properties: { ok: { type: 'boolean' } } },
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const { orgId, postId, parentUid } = request.params
      if (!(await gate(request, reply, orgId, postId))) return
      await markThreadRead(getFirestore(), orgId, postId, parentUid, 'staff')
      return { ok: true }
    }
  )
}
