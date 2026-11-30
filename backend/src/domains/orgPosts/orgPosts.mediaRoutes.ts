import multipart from '@fastify/multipart'
import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify'
import type { Readable } from 'node:stream'

import { getFirestore } from '../../infrastructure/database/firebase.js'
import { requireOrgMember } from '../../infrastructure/auth/rbac.js'
import { photoConsentStatus } from './orgPosts.consent.js'
import {
  MAX_UPLOAD_BYTES,
  UnsupportedImageError,
  newMediaId,
  openMedia,
  processImage,
  saveMedia,
  type MediaSize,
} from './orgPosts.media.js'
import { openVideo, parseRange } from './orgPosts.video.js'
import { resolveStaffAudience, type RequestedAudience } from './staffAudience.js'

/** Pending uploads one person may hold at a time (not yet attached to a post). */
const MAX_PENDING_UPLOADS = 40

const errorResponseSchema = {
  type: 'object',
  required: ['error'],
  additionalProperties: true,
  properties: { error: { type: 'string' }, code: { type: 'string' } },
} as const

/**
 * Pictures and videos never change once stored (a new file gets a new id), so a
 * device may keep them for a week. Private: only this person's own cache, never a
 * shared one. No `Vary: Authorization` — the login token changes every hour and that
 * would make the device forget every picture each time.
 */
const MEDIA_CACHE = 'private, max-age=604800, immutable'

export const mediaEtag = (mediaId: string, variant: string) => `"${mediaId}-${variant}"`

/** The device already has this exact file: answer without touching storage. */
export function isNotModified(request: FastifyRequest, etag: string): boolean {
  return request.headers['if-none-match'] === etag
}

export const sendNotModified = (reply: FastifyReply, etag: string) =>
  reply.code(304).header('ETag', etag).header('Cache-Control', MEDIA_CACHE).send()

/** Send a stored photo: private, never sniffed, shown inline. */
export function sendImage(reply: FastifyReply, stream: Readable, etag?: string) {
  if (etag) reply.header('ETag', etag)
  return reply
    .header('Content-Type', 'image/jpeg')
    .header('Content-Disposition', 'inline')
    .header('X-Content-Type-Options', 'nosniff')
    .header('Cache-Control', MEDIA_CACHE)
    .send(stream)
}

export interface VideoInfo {
  bytes: number
  mime: string
}

/**
 * Send a stored video, in parts when the player asks for them (`Range`). Phones'
 * players always do: they need to jump around in the file and start before it has
 * all arrived.
 */
export async function sendVideo(
  request: FastifyRequest,
  reply: FastifyReply,
  orgId: string,
  mediaId: string,
  info: VideoInfo
) {
  const etag = mediaEtag(mediaId, 'video')
  if (isNotModified(request, etag)) return sendNotModified(reply, etag)

  const range = parseRange(request.headers.range, info.bytes)
  if (range === 'unsatisfiable') {
    return reply.code(416).header('Content-Range', `bytes */${info.bytes}`).send()
  }
  const stream = await openVideo(orgId, mediaId, range ?? undefined)
  if (!stream) return reply.code(404).send({ error: 'Video not found', code: 'MEDIA_NOT_FOUND' })

  reply
    .header('Content-Type', info.mime)
    .header('Content-Disposition', 'inline')
    .header('X-Content-Type-Options', 'nosniff')
    .header('Accept-Ranges', 'bytes')
    .header('ETag', etag)
    .header('Cache-Control', MEDIA_CACHE)
  if (range) {
    reply
      .code(206)
      .header('Content-Range', `bytes ${range.start}-${range.end}/${info.bytes}`)
      .header('Content-Length', range.end - range.start + 1)
  } else {
    reply.header('Content-Length', info.bytes)
  }
  return reply.send(stream)
}

export const sizeFrom = (value: string | undefined): MediaSize =>
  value === 'full' ? 'full' : value === 'medium' ? 'medium' : 'thumb'

export const orgPostsMediaRoute: FastifyPluginAsync = async (fastify) => {
  await fastify.register(multipart, { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } })

  // ── POST /orgs/:orgId/posts/media — upload one photo (not yet published) ───
  fastify.post<{ Params: { orgId: string } }>(
    '/orgs/:orgId/posts/media',
    {
      config: { rateLimit: { max: 60, timeWindow: '1 minute' } },
      schema: {
        tags: ['Parent communication'],
        summary: 'Upload one photo for a post (JPEG, PNG or WebP, up to 10 MB)',
        params: { type: 'object', required: ['orgId'], properties: { orgId: { type: 'string' } } },
        response: {
          201: {
            type: 'object',
            required: ['mediaId'],
            properties: {
              mediaId: { type: 'string' },
              width: { type: 'integer' },
              height: { type: 'integer' },
            },
          },
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          413: errorResponseSchema,
          429: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const { orgId } = request.params
      await requireOrgMember(request, reply, orgId)
      if (reply.sent) return

      const db = getFirestore()
      const uid = request.user!.uid

      const pending = await db
        .collection(`organizations/${orgId}/postMedia`)
        .where('uploadedBy', '==', uid)
        .where('postId', '==', null)
        .get()
      if (pending.docs.filter((d) => !d.data().deletedAt).length >= MAX_PENDING_UPLOADS) {
        return reply.code(429).send({
          error: 'Too many photos waiting to be published',
          code: 'PENDING_LIMIT',
        })
      }

      let buffer: Buffer | null = null
      try {
        for await (const part of request.parts()) {
          if (part.type === 'file' && part.fieldname === 'photo') {
            const chunks: Buffer[] = []
            for await (const chunk of part.file) chunks.push(chunk)
            if (part.file.truncated) {
              return reply.code(413).send({ error: 'The photo is too large', code: 'TOO_LARGE' })
            }
            buffer = Buffer.concat(chunks)
          }
        }
      } catch (err) {
        const code = (err as { code?: string }).code
        if (code === 'FST_REQ_FILE_TOO_LARGE' || code === 'FST_FILES_LIMIT') {
          return reply.code(413).send({ error: 'The photo is too large', code: 'TOO_LARGE' })
        }
        throw err
      }

      if (!buffer || buffer.length === 0) {
        return reply.code(400).send({ error: 'A photo file is required', code: 'NO_FILE' })
      }

      let image
      try {
        image = await processImage(buffer)
      } catch (err) {
        if (err instanceof UnsupportedImageError) {
          return reply.code(400).send({ error: err.message, code: 'UNSUPPORTED_IMAGE' })
        }
        throw err
      }

      const mediaId = newMediaId()
      await saveMedia(orgId, mediaId, image)
      await db.doc(`organizations/${orgId}/postMedia/${mediaId}`).set({
        uploadedBy: uid,
        createdAt: new Date(),
        postId: null,
        width: image.width,
        height: image.height,
        bytes: image.full.length,
        deletedAt: null,
      })

      return reply.code(201).send({ mediaId, width: image.width, height: image.height })
    }
  )

  // ── GET /orgs/:orgId/posts/media/:mediaId — staff preview of a photo ───────
  // Only the person who uploaded it, or an org admin. Parents use the feed route.
  fastify.get<{
    Params: { orgId: string; mediaId: string }
    Querystring: { size?: string }
  }>(
    '/orgs/:orgId/posts/media/:mediaId',
    {
      schema: {
        tags: ['Parent communication'],
        summary: 'View a photo you uploaded (staff)',
        params: {
          type: 'object',
          required: ['orgId', 'mediaId'],
          properties: { orgId: { type: 'string' }, mediaId: { type: 'string' } },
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
      const { orgId, mediaId } = request.params
      const member = await requireOrgMember(request, reply, orgId)
      if (reply.sent) return

      const snap = await getFirestore().doc(`organizations/${orgId}/postMedia/${mediaId}`).get()
      const data = snap.data()
      const allowed = member.role === 'org_admin' || data?.uploadedBy === request.user!.uid
      // Same answer for "missing" and "not yours": do not reveal what exists.
      if (!snap.exists || data?.deletedAt || !allowed) {
        return reply.code(404).send({ error: 'Photo not found', code: 'MEDIA_NOT_FOUND' })
      }

      if (request.query.size === 'video') {
        if (data?.kind !== 'video') {
          return reply.code(404).send({ error: 'Photo not found', code: 'MEDIA_NOT_FOUND' })
        }
        return sendVideo(request, reply, orgId, mediaId, {
          bytes: Number(data.bytes),
          mime: String(data.mime),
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

  // ── POST /orgs/:orgId/posts/photo-eligibility — may photos go to this audience? ──
  fastify.post<{ Params: { orgId: string }; Body: { audience: RequestedAudience } }>(
    '/orgs/:orgId/posts/photo-eligibility',
    {
      schema: {
        tags: ['Parent communication'],
        summary: 'How many children in an audience still lack photo consent',
        params: { type: 'object', required: ['orgId'], properties: { orgId: { type: 'string' } } },
        body: {
          type: 'object',
          required: ['audience'],
          additionalProperties: false,
          properties: {
            audience: {
              type: 'object',
              required: ['type'],
              additionalProperties: false,
              properties: {
                type: { type: 'string', enum: ['organization', 'group', 'child'] },
                groupId: { type: 'string', maxLength: 128 },
                groupOwnerId: { type: 'string', maxLength: 128 },
                childId: { type: 'string', maxLength: 128 },
              },
            },
          },
        },
        response: {
          200: {
            type: 'object',
            required: ['eligible', 'total', 'missing'],
            properties: {
              eligible: { type: 'boolean' },
              total: { type: 'integer' },
              missing: { type: 'integer' },
            },
          },
          400: errorResponseSchema,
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
      const audience = await resolveStaffAudience(
        request,
        reply,
        db,
        orgId,
        member.role === 'org_admin',
        request.body.audience
      )
      if (!audience) return

      const status = await photoConsentStatus(db, orgId, audience)
      return { eligible: status.missing === 0, total: status.total, missing: status.missing }
    }
  )
}
