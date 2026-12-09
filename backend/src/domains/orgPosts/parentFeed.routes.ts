import type { FastifyPluginAsync } from 'fastify'

import { getFirestore } from '../../infrastructure/database/firebase.js'
import { myReactions } from './orgPosts.engagement.js'
import { myThreads } from './orgPosts.replies.js'
import { openMedia } from './orgPosts.media.js'
import {
  isNotModified,
  mediaEtag,
  sendImage,
  sendNotModified,
  sendVideo,
  sizeFrom,
} from './orgPosts.mediaRoutes.js'
import {
  canParentSee,
  childrenConcerned,
  getParentChildIds,
  getParentChildIdsCached,
  type PostMediaRef as MediaEntry,
  makeParentContext,
  pageSection,
  postsPath,
  toPostView,
} from './orgPosts.service.js'

/**
 * Parent side of "news for parents".
 *
 * Every request re-checks, on the server, that the caller is a parent connected
 * to this organization and that each post is meant for them. A post that is not
 * for the caller answers 404 — its existence is not revealed.
 */

const errorResponseSchema = {
  type: 'object',
  required: ['error'],
  additionalProperties: true,
  properties: { error: { type: 'string' }, code: { type: 'string' } },
} as const

const postResponseSchema = {
  type: 'object',
  additionalProperties: true,
  properties: {
    id: { type: 'string' },
    type: { type: 'string' },
    audienceType: { type: 'string' },
    title: { type: ['string', 'null'] },
    body: { type: 'string' },
    authorName: { type: 'string' },
    authorRole: { type: 'string' },
    createdAt: { type: 'string' },
    updatedAt: { type: 'string' },
    pinned: { type: 'boolean' },
    archived: { type: 'boolean' },
    /** which of the caller's children it is about (all of them for news to the whole centre) */
    forChildIds: { type: 'array', items: { type: 'string' } },
  },
} as const

export const parentFeedRoute: FastifyPluginAsync = async (fastify) => {
  fastify.get<{
    Params: { orgId: string }
    Querystring: { limit?: string; cursor?: string; archived?: string }
  }>(
    '/orgs/:orgId/parent/feed',
    {
      schema: {
        tags: ['Parent communication'],
        summary:
          "The organization's news the calling parent is allowed to see; archived=1 for the archive",
        params: {
          type: 'object',
          required: ['orgId'],
          properties: { orgId: { type: 'string' } },
        },
        querystring: {
          type: 'object',
          additionalProperties: true,
          properties: {
            limit: { type: 'string' },
            cursor: { type: 'string' },
            archived: { type: 'string' },
          },
        },
        response: {
          200: {
            type: 'object',
            required: ['items'],
            additionalProperties: true,
            properties: {
              items: { type: 'array', items: postResponseSchema },
              nextCursor: { type: ['string', 'null'] },
            },
          },
          401: errorResponseSchema,
          403: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      if (!request.user) return reply.code(401).send({ error: 'Unauthorized' })
      const { orgId } = request.params
      const db = getFirestore()

      const childIds = await getParentChildIds(db, orgId, request.user.uid)
      if (childIds.length === 0) {
        return reply
          .code(403)
          .send({ error: 'You are not connected to this organization', code: 'NOT_CONNECTED' })
      }

      const ctx = makeParentContext(request.user.uid, childIds)
      const limit = Math.min(Math.max(parseInt(request.query.limit ?? '20', 10) || 20, 1), 50)

      reply.header('Cache-Control', 'private, no-store')
      const section = request.query.archived === '1' ? 'archive' : 'feed'
      const page = await pageSection(db, orgId, section, {
        limit,
        cursor: request.query.cursor,
        visible: (data) => canParentSee(db, orgId, data, ctx),
        // keep who it was addressed to, just long enough to mark each post with its child
        view: (id, data) => ({ ...toPostView(id, data), audience: data.audience }),
      })
      // The group lookups were made while filtering; this reuses them.
      const concerned = await Promise.all(
        page.items.map((item) => childrenConcerned(db, orgId, { audience: item.audience }, ctx))
      )
      // Each item also says what THIS parent reacted with.
      const mine = await myReactions(
        db,
        orgId,
        request.user.uid,
        page.items.map((i) => i.id)
      )
      const threads = await myThreads(
        db,
        orgId,
        request.user.uid,
        page.items.map((i) => i.id)
      )
      return {
        // the audience stays on the server: a parent never learns which other children it reached
        items: page.items.map(({ audience: _audience, ...item }, i) => ({
          ...item,
          forChildIds: concerned[i],
          mine: mine.get(item.id) ?? null,
          thread: threads.get(item.id) ?? { count: 0, unread: 0 },
        })),
        nextCursor: page.nextCursor,
      }
    }
  )

  fastify.get<{ Params: { orgId: string; postId: string } }>(
    '/orgs/:orgId/parent/feed/:postId',
    {
      schema: {
        tags: ['Parent communication'],
        summary: 'One news item, if the calling parent is allowed to see it',
        params: {
          type: 'object',
          required: ['orgId', 'postId'],
          properties: { orgId: { type: 'string' }, postId: { type: 'string' } },
        },
        response: {
          200: postResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      if (!request.user) return reply.code(401).send({ error: 'Unauthorized' })
      const { orgId, postId } = request.params
      const db = getFirestore()

      const childIds = await getParentChildIds(db, orgId, request.user.uid)
      if (childIds.length === 0) {
        return reply
          .code(403)
          .send({ error: 'You are not connected to this organization', code: 'NOT_CONNECTED' })
      }

      const snap = await db.doc(`${postsPath(orgId)}/${postId}`).get()
      const ctx = makeParentContext(request.user.uid, childIds)
      const forChildIds = snap.exists ? await childrenConcerned(db, orgId, snap.data()!, ctx) : []
      if (forChildIds.length === 0) {
        return reply.code(404).send({ error: 'Post not found', code: 'POST_NOT_FOUND' })
      }

      reply.header('Cache-Control', 'private, no-store')
      const mine = await myReactions(db, orgId, request.user.uid, [snap.id])
      const threads = await myThreads(db, orgId, request.user.uid, [snap.id])
      return {
        ...toPostView(snap.id, snap.data()!),
        forChildIds,
        mine: mine.get(snap.id) ?? null,
        thread: threads.get(snap.id) ?? { count: 0, unread: 0 },
      }
    }
  )

  // ── GET /orgs/:orgId/parent/feed/:postId/media/:mediaId ────────────────────
  // A photo or video is only reachable through the post it belongs to, with the same
  // checks as the post itself — there is no public or guessable URL.
  fastify.get<{
    Params: { orgId: string; postId: string; mediaId: string }
    Querystring: { size?: string }
  }>(
    '/orgs/:orgId/parent/feed/:postId/media/:mediaId',
    {
      schema: {
        tags: ['Parent communication'],
        summary: 'A photo of a news item the calling parent is allowed to see',
        params: {
          type: 'object',
          required: ['orgId', 'postId', 'mediaId'],
          properties: {
            orgId: { type: 'string' },
            postId: { type: 'string' },
            mediaId: { type: 'string' },
          },
        },
        querystring: {
          type: 'object',
          additionalProperties: true,
          properties: { size: { type: 'string', enum: ['thumb', 'medium', 'full', 'video'] } },
        },
        response: { 401: errorResponseSchema, 403: errorResponseSchema, 404: errorResponseSchema },
      },
    },
    async (request, reply) => {
      if (!request.user) return reply.code(401).send({ error: 'Unauthorized' })
      const { orgId, postId, mediaId } = request.params
      const db = getFirestore()

      const childIds = await getParentChildIdsCached(db, orgId, request.user.uid)
      if (childIds.length === 0) {
        return reply
          .code(403)
          .send({ error: 'You are not connected to this organization', code: 'NOT_CONNECTED' })
      }

      const snap = await db.doc(`${postsPath(orgId)}/${postId}`).get()
      const ctx = makeParentContext(request.user.uid, childIds)
      const data = snap.data()
      const entry = ((data?.media as Array<MediaEntry> | undefined) ?? []).find(
        (m) => m.id === mediaId
      )
      const belongs = !!entry
      // One answer for every "no": missing, deleted, not your child's, not this post's.
      if (!snap.exists || !belongs || !(await canParentSee(db, orgId, data!, ctx))) {
        return reply.code(404).send({ error: 'Photo not found', code: 'MEDIA_NOT_FOUND' })
      }

      if (request.query.size === 'video') {
        if (entry?.kind !== 'video') {
          return reply.code(404).send({ error: 'Photo not found', code: 'MEDIA_NOT_FOUND' })
        }
        return sendVideo(request, reply, orgId, mediaId, {
          bytes: Number(entry.bytes),
          mime: String(entry.mime),
        })
      }

      const size = sizeFrom(request.query.size)
      const etag = mediaEtag(mediaId, size)
      if (isNotModified(request, etag)) return sendNotModified(reply, etag)
      const stream = await openMedia(orgId, mediaId, size)
      if (!stream)
        return reply.code(404).send({ error: 'Photo not found', code: 'MEDIA_NOT_FOUND' })
      return sendImage(reply, stream, etag)
    }
  )
}
