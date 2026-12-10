import multipart from '@fastify/multipart'
import type { FastifyPluginAsync } from 'fastify'

import { getFirestore } from '../../infrastructure/database/firebase.js'
import { requireOrgMember } from '../../infrastructure/auth/rbac.js'
import {
  MAX_UPLOAD_BYTES,
  UnsupportedImageError,
  processImage,
  saveMedia,
} from './orgPosts.media.js'
import {
  ALLOWED_VIDEO_MIME,
  MAX_PENDING_VIDEOS,
  MAX_VIDEO_BYTES,
  MAX_VIDEO_CHUNKS,
  MAX_VIDEO_SECONDS,
  UnsupportedVideoError,
  VIDEO_CHUNK_BYTES,
  assembleVideo,
  deleteChunks,
  deleteVideoFile,
  saveChunk,
  totalChunksFor,
} from './orgPosts.video.js'
import { newMediaId } from './orgPosts.media.js'
import { enqueueVideoShrink, startVideoShrinkJob } from './orgPosts.videoJobs.js'
import { needsShrinking } from './orgPosts.videoTranscode.js'

const errorResponseSchema = {
  type: 'object',
  required: ['error'],
  additionalProperties: true,
  properties: { error: { type: 'string' }, code: { type: 'string' } },
} as const

const orgParams = {
  type: 'object',
  required: ['orgId'],
  properties: { orgId: { type: 'string' } },
} as const

const uploadsPath = (orgId: string) => `organizations/${orgId}/videoUploads`

/**
 * Staff upload of one video, in three steps:
 *   1. start  — says how big it is; gets an upload id and the chunk size;
 *   2. chunks — each part (up to 8 MB) as raw bytes; can be retried one by one;
 *   3. finish — joins and checks the parts; the poster photo travels with this step.
 * The result is a media id used exactly like a photo's when publishing the post.
 */
export const orgPostsVideoRoute: FastifyPluginAsync = async (fastify) => {
  await fastify.register(multipart, { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } })
  fastify.addContentTypeParser(
    'application/octet-stream',
    { parseAs: 'buffer', bodyLimit: VIDEO_CHUNK_BYTES + 1024 },
    (_request, body, done) => done(null, body)
  )

  // ── 1. start ──────────────────────────────────────────────────────────────
  fastify.post<{
    Params: { orgId: string }
    Body: { size: number; mime: string; width?: number; height?: number; duration?: number }
  }>(
    '/orgs/:orgId/posts/video',
    {
      config: { rateLimit: { max: 20, timeWindow: '1 minute' } },
      schema: {
        tags: ['Parent communication'],
        summary: 'Start uploading a video for a post (MP4 or MOV, up to 200 MB)',
        params: orgParams,
        body: {
          type: 'object',
          required: ['size', 'mime'],
          additionalProperties: false,
          properties: {
            size: { type: 'integer', minimum: 1 },
            mime: { type: 'string', maxLength: 40 },
            width: { type: 'integer', minimum: 1, maximum: 10000 },
            height: { type: 'integer', minimum: 1, maximum: 10000 },
            duration: { type: 'number', minimum: 0 },
          },
        },
        response: {
          201: {
            type: 'object',
            required: ['uploadId', 'chunkSize', 'totalChunks'],
            properties: {
              uploadId: { type: 'string' },
              chunkSize: { type: 'integer' },
              totalChunks: { type: 'integer' },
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

      const { size, mime, width, height, duration } = request.body
      if (!ALLOWED_VIDEO_MIME.has(mime)) {
        return reply
          .code(400)
          .send({ error: 'Only MP4 and MOV videos are allowed', code: 'UNSUPPORTED_VIDEO' })
      }
      if (size > MAX_VIDEO_BYTES) {
        return reply.code(413).send({
          error: `The video is too large (up to ${MAX_VIDEO_BYTES / 1024 / 1024} MB)`,
          code: 'TOO_LARGE',
        })
      }
      if (duration !== undefined && duration > MAX_VIDEO_SECONDS) {
        return reply.code(413).send({
          error: `The video is too long (up to ${MAX_VIDEO_SECONDS / 60} minutes)`,
          code: 'TOO_LONG',
        })
      }

      const db = getFirestore()
      const uid = request.user!.uid
      const pending = await db
        .collection(`organizations/${orgId}/postMedia`)
        .where('uploadedBy', '==', uid)
        .where('postId', '==', null)
        .get()
      const pendingVideos = pending.docs.filter(
        (d) => d.data().kind === 'video' && !d.data().deletedAt
      )
      if (pendingVideos.length >= MAX_PENDING_VIDEOS) {
        return reply
          .code(429)
          .send({ error: 'Too many videos waiting to be published', code: 'PENDING_LIMIT' })
      }

      const uploadId = newMediaId()
      await db.doc(`${uploadsPath(orgId)}/${uploadId}`).set({
        uploadedBy: uid,
        createdAt: new Date(),
        size,
        mime,
        width: width ?? null,
        height: height ?? null,
        duration: duration ?? null,
        totalChunks: totalChunksFor(size),
        finishedAt: null,
      })
      return reply
        .code(201)
        .send({ uploadId, chunkSize: VIDEO_CHUNK_BYTES, totalChunks: totalChunksFor(size) })
    }
  )

  // ── 2. one chunk ──────────────────────────────────────────────────────────
  fastify.post<{ Params: { orgId: string; uploadId: string; index: string }; Body: Buffer }>(
    '/orgs/:orgId/posts/video/:uploadId/chunks/:index',
    {
      config: { rateLimit: { max: 120, timeWindow: '1 minute' } },
      schema: {
        tags: ['Parent communication'],
        summary: 'Upload one part of a video (raw bytes)',
        params: {
          type: 'object',
          required: ['orgId', 'uploadId', 'index'],
          properties: {
            orgId: { type: 'string' },
            uploadId: { type: 'string' },
            index: { type: 'string' },
          },
        },
        response: {
          200: { type: 'object', properties: { received: { type: 'integer' } } },
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
          413: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const { orgId, uploadId } = request.params
      await requireOrgMember(request, reply, orgId)
      if (reply.sent) return

      const session = await getSession(orgId, uploadId, request.user!.uid)
      if (!session) {
        return reply.code(404).send({ error: 'Upload not found', code: 'UPLOAD_NOT_FOUND' })
      }

      const index = Number(request.params.index)
      const body = request.body
      if (!Number.isInteger(index) || index < 0 || index >= session.totalChunks) {
        return reply.code(400).send({ error: 'Unknown part of the video', code: 'BAD_CHUNK' })
      }
      if (!Buffer.isBuffer(body) || body.length === 0 || body.length > VIDEO_CHUNK_BYTES) {
        return reply.code(400).send({ error: 'The part is empty or too large', code: 'BAD_CHUNK' })
      }
      // Every part is full-size except the last one, which holds the rest.
      const expected =
        index === session.totalChunks - 1
          ? session.size - VIDEO_CHUNK_BYTES * (session.totalChunks - 1)
          : VIDEO_CHUNK_BYTES
      if (body.length !== expected) {
        return reply.code(400).send({ error: 'The part has the wrong size', code: 'BAD_CHUNK' })
      }

      await saveChunk(orgId, uploadId, index, body)
      return { received: index }
    }
  )

  // ── 3. finish ─────────────────────────────────────────────────────────────
  fastify.post<{ Params: { orgId: string; uploadId: string } }>(
    '/orgs/:orgId/posts/video/:uploadId/finish',
    {
      config: { rateLimit: { max: 20, timeWindow: '1 minute' } },
      schema: {
        tags: ['Parent communication'],
        summary: 'Finish a video upload (optionally with its poster photo, field "poster")',
        params: {
          type: 'object',
          required: ['orgId', 'uploadId'],
          properties: { orgId: { type: 'string' }, uploadId: { type: 'string' } },
        },
        response: {
          201: {
            type: 'object',
            required: ['mediaId'],
            properties: {
              mediaId: { type: 'string' },
              width: { type: 'integer' },
              height: { type: 'integer' },
              duration: { type: ['number', 'null'] },
              bytes: { type: 'integer' },
              mime: { type: 'string' },
              hasPoster: { type: 'boolean' },
            },
          },
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
          409: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const { orgId, uploadId } = request.params
      await requireOrgMember(request, reply, orgId)
      if (reply.sent) return

      const uid = request.user!.uid
      const session = await getSession(orgId, uploadId, uid)
      if (!session) {
        return reply.code(404).send({ error: 'Upload not found', code: 'UPLOAD_NOT_FOUND' })
      }
      if (session.finishedAt) {
        return reply.code(409).send({ error: 'Already finished', code: 'ALREADY_FINISHED' })
      }

      // The poster is optional: a failed one must not lose the video.
      let poster: Awaited<ReturnType<typeof processImage>> | null = null
      if (request.isMultipart()) {
        for await (const part of request.parts()) {
          if (part.type === 'file' && part.fieldname === 'poster') {
            const chunks: Buffer[] = []
            for await (const chunk of part.file) chunks.push(chunk)
            if (!part.file.truncated && chunks.length > 0) {
              try {
                poster = await processImage(Buffer.concat(chunks))
              } catch (err) {
                if (!(err instanceof UnsupportedImageError)) throw err
              }
            }
          } else if (part.type === 'file') {
            part.file.resume()
          }
        }
      }

      let bytes: number
      try {
        bytes = await assembleVideo({
          orgId,
          uploadId,
          chunks: session.totalChunks,
          declaredBytes: session.size,
          mime: session.mime,
        })
      } catch (err) {
        if (err instanceof UnsupportedVideoError) {
          return reply.code(400).send({ error: err.message, code: 'UNSUPPORTED_VIDEO' })
        }
        throw err
      }

      if (poster) await saveMedia(orgId, uploadId, poster)

      const width = poster?.width ?? session.width ?? 0
      const height = poster?.height ?? session.height ?? 0
      const db = getFirestore()
      await db.doc(`organizations/${orgId}/postMedia/${uploadId}`).set({
        kind: 'video',
        uploadedBy: uid,
        createdAt: new Date(),
        postId: null,
        width: session.width ?? width,
        height: session.height ?? height,
        duration: session.duration,
        bytes,
        mime: session.mime,
        hasPoster: !!poster,
        deletedAt: null,
      })
      await db.doc(`${uploadsPath(orgId)}/${uploadId}`).update({ finishedAt: new Date() })

      // Phone originals are far too heavy for parents' phones: queue it to be shrunk. Never
      // fails the upload; until it is done the original plays as it did before.
      if (!session.duration || needsShrinking({ bytes, duration: session.duration })) {
        try {
          await enqueueVideoShrink(db, orgId, uploadId)
          await startVideoShrinkJob(request.log) // before the reply: later, the CPU may be throttled
        } catch (err) {
          request.log.warn({ err, uploadId }, 'could not queue the video to be shrunk')
        }
      }

      return reply.code(201).send({
        mediaId: uploadId,
        width: session.width ?? width,
        height: session.height ?? height,
        duration: session.duration,
        bytes,
        mime: session.mime,
        hasPoster: !!poster,
      })
    }
  )

  // ── cancel: the uploader changed their mind ───────────────────────────────
  fastify.delete<{ Params: { orgId: string; uploadId: string } }>(
    '/orgs/:orgId/posts/video/:uploadId',
    {
      schema: {
        tags: ['Parent communication'],
        summary: 'Cancel an unfinished video upload, or drop an unpublished video',
        params: {
          type: 'object',
          required: ['orgId', 'uploadId'],
          properties: { orgId: { type: 'string' }, uploadId: { type: 'string' } },
        },
        response: { 204: { type: 'null' }, 401: errorResponseSchema, 403: errorResponseSchema },
      },
    },
    async (request, reply) => {
      const { orgId, uploadId } = request.params
      await requireOrgMember(request, reply, orgId)
      if (reply.sent) return

      const session = await getSession(orgId, uploadId, request.user!.uid)
      if (session) {
        const db = getFirestore()
        const mediaRef = db.doc(`organizations/${orgId}/postMedia/${uploadId}`)
        const media = await mediaRef.get()
        // A video that is already part of a post is not removable from here.
        if (!(media.exists && media.data()?.postId)) {
          await deleteChunks(orgId, uploadId, session.totalChunks)
          await deleteVideoFile(orgId, uploadId)
          if (media.exists) await mediaRef.update({ deletedAt: new Date() })
          await db.doc(`${uploadsPath(orgId)}/${uploadId}`).delete()
        }
      }
      return reply.code(204).send()
    }
  )
}

interface UploadSession {
  size: number
  mime: string
  width: number | null
  height: number | null
  duration: number | null
  totalChunks: number
  finishedAt: Date | null
}

/** The caller's own upload session, or null (missing or someone else's: same answer). */
async function getSession(
  orgId: string,
  uploadId: string,
  uid: string
): Promise<UploadSession | null> {
  const snap = await getFirestore()
    .doc(`${uploadsPath(orgId)}/${uploadId}`)
    .get()
  const data = snap.data()
  if (!snap.exists || !data || data.uploadedBy !== uid) return null
  if (data.totalChunks > MAX_VIDEO_CHUNKS) return null
  return data as UploadSession
}
