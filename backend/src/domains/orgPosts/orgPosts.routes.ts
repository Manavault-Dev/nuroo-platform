import type { FastifyPluginAsync, FastifyBaseLogger, FastifyReply, FastifyRequest } from 'fastify'
import type { Firestore } from 'firebase-admin/firestore'

import { getFirestore } from '../../infrastructure/database/firebase.js'
import { requireOrgMember } from '../../infrastructure/auth/rbac.js'
import { writeAudit } from '../../infrastructure/audit/audit.js'
import { dispatchToMany } from '../../modules/notifications/index.js'
import { photoConsentStatus } from './orgPosts.consent.js'
import { MAX_PHOTOS_PER_POST, deleteMediaFiles } from './orgPosts.media.js'
import { MAX_VIDEOS_PER_POST } from './orgPosts.video.js'
import { resolveStaffAudience, type RequestedAudience } from './staffAudience.js'
import {
  POST_TYPES,
  pagePosts,
  postsPath,
  resolveRecipients,
  toStaffPostView,
  type PostAudience,
  type PostType,
  type PostMediaRef,
} from './orgPosts.service.js'

/**
 * Staff side of "news for parents".
 *
 *   org admin  -> any audience (whole organization, any group, any child)
 *   specialist -> only their own groups and children assigned to them
 *
 * Whole-organization news is admin-only on purpose: a specialist speaks to
 * their own families, not to everyone.
 */

const errorResponseSchema = {
  type: 'object',
  required: ['error'],
  additionalProperties: true,
  properties: { error: { type: 'string' }, code: { type: 'string' } },
} as const

const orgParamsSchema = {
  type: 'object',
  required: ['orgId'],
  properties: { orgId: { type: 'string' } },
} as const

const postParamsSchema = {
  type: 'object',
  required: ['orgId', 'postId'],
  properties: { orgId: { type: 'string' }, postId: { type: 'string' } },
} as const

const audienceSchema = {
  type: 'object',
  required: ['type'],
  additionalProperties: false,
  properties: {
    type: { type: 'string', enum: ['organization', 'group', 'child'] },
    groupId: { type: 'string', minLength: 1, maxLength: 128 },
    groupOwnerId: { type: 'string', minLength: 1, maxLength: 128 },
    childId: { type: 'string', minLength: 1, maxLength: 128 },
  },
} as const

const createBodySchema = {
  type: 'object',
  required: ['type', 'audience'],
  additionalProperties: false,
  properties: {
    type: { type: 'string', enum: [...POST_TYPES] },
    title: { type: 'string', maxLength: 200 },
    // May be empty when the post is photos only (checked in the handler).
    body: { type: 'string', maxLength: 5000 },
    audience: audienceSchema,
    mediaIds: {
      type: 'array',
      maxItems: MAX_PHOTOS_PER_POST,
      items: { type: 'string', minLength: 8, maxLength: 64 },
    },
  },
} as const

const updateBodySchema = {
  type: 'object',
  additionalProperties: false,
  minProperties: 1,
  properties: {
    title: { type: ['string', 'null'], maxLength: 200 },
    body: { type: 'string', minLength: 1, maxLength: 5000 },
  },
} as const

const postResponseSchema = {
  type: 'object',
  additionalProperties: true,
  properties: {
    id: { type: 'string' },
    type: { type: 'string' },
    audienceType: { type: 'string' },
    audience: { type: 'object', additionalProperties: true },
    media: { type: 'array', items: { type: 'object', additionalProperties: true } },
    title: { type: ['string', 'null'] },
    body: { type: 'string' },
    authorName: { type: 'string' },
    authorRole: { type: 'string' },
    createdAt: { type: 'string' },
    updatedAt: { type: 'string' },
  },
} as const

export async function authorName(db: Firestore, uid: string, fallback: string): Promise<string> {
  try {
    const snap = await db.doc(`specialists/${uid}`).get()
    const data = snap.data()
    const name = (data?.fullName || data?.name) as string | undefined
    if (name) return name
  } catch {
    /* fall back */
  }
  return fallback
}

/** Parents are told that something new is there — never what it says. */
export async function notifyParents(
  log: FastifyBaseLogger,
  db: Firestore,
  orgId: string,
  postId: string,
  audience: PostAudience,
  authorId: string
): Promise<void> {
  try {
    const [recipients, orgSnap] = await Promise.all([
      resolveRecipients(db, orgId, audience),
      db.doc(`organizations/${orgId}`).get(),
    ])
    // "Seen by 18 of 24" needs the 24: remember it on the post (as of publishing).
    await db
      .doc(`${postsPath(orgId)}/${postId}`)
      .update({ recipientCount: recipients.length })
      .catch(() => undefined)
    const targets = recipients.filter((uid) => uid !== authorId)
    if (targets.length === 0) return
    await dispatchToMany(targets, {
      orgId,
      role: 'parent',
      type: 'org_post_published',
      category: 'organizationUpdates',
      title: (orgSnap.data()?.name as string | undefined) ?? 'Nuroo',
      body: 'Новая публикация от организации. Нажмите, чтобы открыть.',
      metadata: { orgId, postId, deepLink: `/organizations/${orgId}/feed/${postId}` },
      channel: 'both',
      // One notification per parent per post, even if this runs twice.
      dedupKey: `org_post:${postId}`,
    })
  } catch (err) {
    log.error({ err, orgId, postId }, 'Failed to notify parents about a new post')
  }
}

export const orgPostsRoute: FastifyPluginAsync = async (fastify) => {
  // ── POST /orgs/:orgId/posts ────────────────────────────────────────────────
  fastify.post<{
    Params: { orgId: string }
    Body: {
      type: PostType
      title?: string
      body?: string
      audience: RequestedAudience
      mediaIds?: string[]
    }
  }>(
    '/orgs/:orgId/posts',
    {
      config: { rateLimit: { max: 30, timeWindow: '1 minute' } },
      schema: {
        tags: ['Parent communication'],
        summary: 'Publish news for parents (organization, group or one child)',
        params: orgParamsSchema,
        body: createBodySchema,
        response: {
          201: postResponseSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const { orgId } = request.params
      const member = await requireOrgMember(request, reply, orgId)
      if (reply.sent) return

      const db = getFirestore()
      const uid = request.user!.uid
      const isAdmin = member.role === 'org_admin'
      const { type, title } = request.body
      const body = (request.body.body ?? '').trim()
      const mediaIds = [...new Set(request.body.mediaIds ?? [])]
      const requested = request.body.audience

      // A post needs words or photos — an empty one helps nobody.
      if (!body && mediaIds.length === 0) {
        return reply.code(400).send({ error: 'Write a text or add a photo', code: 'EMPTY_POST' })
      }

      // A child update is, by definition, for one child — and only for one child.
      if ((type === 'child_update') !== (requested.type === 'child')) {
        return reply.code(400).send({
          error: 'A child update must be addressed to one child (and only those)',
          code: 'AUDIENCE_TYPE_MISMATCH',
        })
      }

      const audience = await resolveStaffAudience(request, reply, db, orgId, isAdmin, requested)
      if (!audience) return

      // ── Photos: must be your own fresh uploads, and every child needs consent ──
      const media: PostMediaRef[] = []
      const mediaRefs: Array<ReturnType<typeof db.doc>> = []
      if (mediaIds.length > 0) {
        const snaps = await Promise.all(
          mediaIds.map((id) => db.doc(`organizations/${orgId}/postMedia/${id}`).get())
        )
        for (let i = 0; i < snaps.length; i++) {
          const data = snaps[i].data()
          // Not found, someone else's upload, already attached, or removed.
          if (!snaps[i].exists || data?.uploadedBy !== uid || data?.postId || data?.deletedAt) {
            return reply.code(400).send({
              error: 'One of the photos is not available — upload it again',
              code: 'MEDIA_INVALID',
            })
          }
          media.push(
            data.kind === 'video'
              ? {
                  id: mediaIds[i],
                  kind: 'video',
                  width: data.width,
                  height: data.height,
                  duration: data.duration ?? null,
                  bytes: data.bytes,
                  mime: data.mime,
                  hasPoster: data.hasPoster === true,
                }
              : { id: mediaIds[i], width: data.width, height: data.height }
          )
          mediaRefs.push(db.doc(`organizations/${orgId}/postMedia/${mediaIds[i]}`))
        }

        if (media.filter((m) => m.kind === 'video').length > MAX_VIDEOS_PER_POST) {
          return reply.code(400).send({
            error: `A post can have up to ${MAX_VIDEOS_PER_POST} videos`,
            code: 'TOO_MANY_VIDEOS',
          })
        }

        const consent = await photoConsentStatus(db, orgId, audience)
        if (consent.missing > 0) {
          return reply.code(422).send({
            error: 'Not every child in this audience has photo consent',
            code: 'PHOTO_CONSENT_MISSING',
            missing: consent.missing,
            total: consent.total,
          })
        }
      }

      const now = new Date()
      const name = await authorName(db, uid, request.user!.email?.split('@')[0] ?? 'Nuroo')
      const doc = {
        type,
        audience,
        title: title?.trim() || null,
        body,
        media,
        authorId: uid,
        authorName: name,
        authorRole: isAdmin ? 'org_admin' : 'specialist',
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      }

      // The post and the attachment of its photos succeed or fail together.
      const ref = db.collection(postsPath(orgId)).doc()
      const batch = db.batch()
      batch.set(ref, doc)
      for (const mediaRef of mediaRefs) batch.update(mediaRef, { postId: ref.id })
      await batch.commit()

      writeAudit({
        db,
        orgId,
        entityType: 'post',
        entityId: ref.id,
        action: 'post.created',
        actorId: uid,
        actorRole: isAdmin ? 'org_admin' : 'specialist',
        // Metadata only — never the text of a message about a child.
        after: { type, audience, photos: media.length },
      })

      // Delivery is asynchronous: the author does not wait for pushes.
      void notifyParents(fastify.log, db, orgId, ref.id, audience, uid)

      return reply.code(201).send(toStaffPostView(ref.id, doc))
    }
  )

  // ── GET /orgs/:orgId/posts ─────────────────────────────────────────────────
  fastify.get<{ Params: { orgId: string }; Querystring: { limit?: string; cursor?: string } }>(
    '/orgs/:orgId/posts',
    {
      schema: {
        tags: ['Parent communication'],
        summary: 'List posts you can manage (admins: all, specialists: their own)',
        params: orgParamsSchema,
        querystring: {
          type: 'object',
          additionalProperties: true,
          properties: { limit: { type: 'string' }, cursor: { type: 'string' } },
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
      const { orgId } = request.params
      const member = await requireOrgMember(request, reply, orgId)
      if (reply.sent) return

      const uid = request.user!.uid
      const isAdmin = member.role === 'org_admin'
      const limit = Math.min(Math.max(parseInt(request.query.limit ?? '20', 10) || 20, 1), 50)

      return pagePosts(getFirestore(), orgId, {
        limit,
        cursor: request.query.cursor,
        visible: async (data) => !data.deletedAt && (isAdmin || data.authorId === uid),
        view: toStaffPostView,
      })
    }
  )

  // Edit / delete: the author, or an org admin. The audience cannot be changed
  // after publishing (it would silently show the post to different families).
  const loadManageable = async (
    request: FastifyRequest,
    reply: FastifyReply,
    orgId: string,
    postId: string
  ) => {
    const member = await requireOrgMember(request, reply, orgId)
    if (reply.sent) return null
    const db = getFirestore()
    const ref = db.doc(`${postsPath(orgId)}/${postId}`)
    const snap = await ref.get()
    if (!snap.exists || snap.data()?.deletedAt) {
      reply.code(404).send({ error: 'Post not found', code: 'POST_NOT_FOUND' })
      return null
    }
    const isAdmin = member.role === 'org_admin'
    if (!isAdmin && snap.data()?.authorId !== request.user!.uid) {
      reply.code(403).send({ error: 'You can only change your own posts', code: 'NOT_YOUR_POST' })
      return null
    }
    return { db, ref, data: snap.data()!, isAdmin }
  }

  // ── PATCH /orgs/:orgId/posts/:postId ───────────────────────────────────────
  fastify.patch<{
    Params: { orgId: string; postId: string }
    Body: { title?: string | null; body?: string }
  }>(
    '/orgs/:orgId/posts/:postId',
    {
      schema: {
        tags: ['Parent communication'],
        summary: 'Edit the title or text of a post',
        params: postParamsSchema,
        body: updateBodySchema,
        response: {
          200: postResponseSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const { orgId, postId } = request.params
      // Unknown fields (e.g. an attempt to change the audience) are dropped by
      // validation; an edit that changes nothing is a mistake, not a success.
      if (request.body.title === undefined && request.body.body === undefined) {
        return reply
          .code(400)
          .send({ error: 'Only the title and text can be edited', code: 'NOTHING_TO_UPDATE' })
      }
      const found = await loadManageable(request, reply, orgId, postId)
      if (!found) return

      const patch: Record<string, unknown> = { updatedAt: new Date() }
      if (request.body.title !== undefined) patch.title = request.body.title?.trim() || null
      if (request.body.body !== undefined) patch.body = request.body.body.trim()
      await found.ref.update(patch)

      writeAudit({
        db: found.db,
        orgId,
        entityType: 'post',
        entityId: postId,
        action: 'post.updated',
        actorId: request.user!.uid,
        actorRole: found.isAdmin ? 'org_admin' : 'specialist',
        after: { fields: Object.keys(patch).filter((k) => k !== 'updatedAt') },
      })

      return toStaffPostView(postId, { ...found.data, ...patch })
    }
  )

  // ── DELETE /orgs/:orgId/posts/:postId ──────────────────────────────────────
  fastify.delete<{ Params: { orgId: string; postId: string } }>(
    '/orgs/:orgId/posts/:postId',
    {
      schema: {
        tags: ['Parent communication'],
        summary: 'Delete a post (it disappears for parents immediately)',
        params: postParamsSchema,
        response: {
          200: {
            type: 'object',
            required: ['ok'],
            properties: { ok: { type: 'boolean' } },
          },
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const { orgId, postId } = request.params
      const found = await loadManageable(request, reply, orgId, postId)
      if (!found) return

      // Soft delete: gone for every reader at once, kept for the audit trail.
      // The photo files themselves are removed — we do not keep children's
      // pictures once the organization has taken the post down.
      await found.ref.update({ deletedAt: new Date(), updatedAt: new Date() })
      const mediaIds = ((found.data.media as Array<{ id: string }> | undefined) ?? []).map(
        (m) => m.id
      )
      await Promise.all(
        mediaIds.map((id) =>
          getFirestore()
            .doc(`organizations/${orgId}/postMedia/${id}`)
            .update({ deletedAt: new Date() })
            .catch(() => undefined)
        )
      )
      await deleteMediaFiles(orgId, mediaIds)

      writeAudit({
        db: found.db,
        orgId,
        entityType: 'post',
        entityId: postId,
        action: 'post.deleted',
        actorId: request.user!.uid,
        actorRole: found.isAdmin ? 'org_admin' : 'specialist',
        after: { audience: found.data.audience },
      })

      return { ok: true }
    }
  )
}
