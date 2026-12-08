import type { FastifyPluginAsync, FastifyReply } from 'fastify'
import type { Firestore } from 'firebase-admin/firestore'

import { writeAudit } from '../../infrastructure/audit/audit.js'
import { loadManageable } from './orgPosts.routes.js'
import {
  MAX_PINNED,
  archiveCutoff,
  postsPath,
  toDate,
  toStaffPostView,
} from './orgPosts.service.js'

/**
 * Pinning and the archive of news for parents. Who may do it: the author, or an org admin
 * (the same as editing).
 *
 *   pin      : the post heads the feed and never ages into the archive
 *   archive  : the post leaves the feed at once; parents still find it in their archive
 *   return   : back to the feed. An old post would age straight back into the archive, so it
 *              returns pinned.
 */

const errorResponseSchema = {
  type: 'object',
  required: ['error'],
  additionalProperties: true,
  properties: { error: { type: 'string' }, code: { type: 'string' } },
} as const

const postParamsSchema = {
  type: 'object',
  required: ['orgId', 'postId'],
  properties: { orgId: { type: 'string' }, postId: { type: 'string' } },
} as const

const okResponse = {
  200: { type: 'object', additionalProperties: true },
  401: errorResponseSchema,
  403: errorResponseSchema,
  404: errorResponseSchema,
  409: errorResponseSchema,
} as const

/** Room for one more pinned post? Answers 409 PIN_LIMIT when not. */
async function roomToPin(
  db: Firestore,
  orgId: string,
  postId: string,
  reply: FastifyReply
): Promise<boolean> {
  const snap = await db.collection(postsPath(orgId)).where('pinned', '==', true).get()
  const others = snap.docs.filter(
    (d) => d.id !== postId && !d.data().deletedAt && !d.data().archivedAt
  ).length
  if (others < MAX_PINNED) return true
  reply.code(409).send({
    error: `Up to ${MAX_PINNED} posts can be pinned: unpin one first`,
    code: 'PIN_LIMIT',
    max: MAX_PINNED,
  })
  return false
}

export const orgPostsArchiveRoute: FastifyPluginAsync = async (fastify) => {
  // ── PUT /orgs/:orgId/posts/:postId/pin ─────────────────────────────────────
  fastify.put<{ Params: { orgId: string; postId: string }; Body: { pinned: boolean } }>(
    '/orgs/:orgId/posts/:postId/pin',
    {
      schema: {
        tags: ['Parent communication'],
        summary: 'Pin a post above the feed (it stays out of the archive), or unpin it',
        params: postParamsSchema,
        body: {
          type: 'object',
          required: ['pinned'],
          additionalProperties: false,
          properties: { pinned: { type: 'boolean' } },
        },
        response: okResponse,
      },
    },
    async (request, reply) => {
      const { orgId, postId } = request.params
      const found = await loadManageable(request, reply, orgId, postId)
      if (!found) return
      const { pinned } = request.body
      if (pinned && !(await roomToPin(found.db, orgId, postId, reply))) return

      const now = new Date()
      // Pinning an archived post brings it back to the feed.
      const patch = pinned
        ? { pinned: true, pinnedAt: now, archivedAt: null, archivedBy: null }
        : { pinned: false, pinnedAt: null }
      await found.ref.update(patch)

      writeAudit({
        db: found.db,
        orgId,
        entityType: 'post',
        entityId: postId,
        action: pinned ? 'post.pinned' : 'post.unpinned',
        actorId: request.user!.uid,
        actorRole: found.isAdmin ? 'org_admin' : 'specialist',
      })
      return toStaffPostView(postId, { ...found.data, ...patch })
    }
  )

  // ── PUT /orgs/:orgId/posts/:postId/archive ─────────────────────────────────
  fastify.put<{ Params: { orgId: string; postId: string }; Body: { archived: boolean } }>(
    '/orgs/:orgId/posts/:postId/archive',
    {
      schema: {
        tags: ['Parent communication'],
        summary: 'Move a post to the archive, or return it to the feed',
        params: postParamsSchema,
        body: {
          type: 'object',
          required: ['archived'],
          additionalProperties: false,
          properties: { archived: { type: 'boolean' } },
        },
        response: okResponse,
      },
    },
    async (request, reply) => {
      const { orgId, postId } = request.params
      const found = await loadManageable(request, reply, orgId, postId)
      if (!found) return
      const uid = request.user!.uid
      const now = new Date()

      let patch: Record<string, unknown>
      if (request.body.archived) {
        patch = { archivedAt: now, archivedBy: uid, pinned: false, pinnedAt: null }
      } else {
        const old = toDate(found.data.createdAt).getTime() < archiveCutoff(now).getTime()
        if (old && found.data.pinned !== true) {
          if (!(await roomToPin(found.db, orgId, postId, reply))) return
          patch = { archivedAt: null, archivedBy: null, pinned: true, pinnedAt: now }
        } else {
          patch = { archivedAt: null, archivedBy: null }
        }
      }
      await found.ref.update(patch)

      writeAudit({
        db: found.db,
        orgId,
        entityType: 'post',
        entityId: postId,
        action: request.body.archived ? 'post.archived' : 'post.unarchived',
        actorId: uid,
        actorRole: found.isAdmin ? 'org_admin' : 'specialist',
      })
      return toStaffPostView(postId, { ...found.data, ...patch })
    }
  )
}
