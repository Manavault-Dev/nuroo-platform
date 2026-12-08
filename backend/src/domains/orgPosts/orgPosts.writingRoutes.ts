import multipart from '@fastify/multipart'
import type { FastifyPluginAsync, FastifyReply } from 'fastify'

import { requireOrgMember } from '../../infrastructure/auth/rbac.js'
import { LogEvent, logEvent } from '../../shared/observability/logger.js'
import { POST_TYPES, type PostType } from './orgPosts.service.js'
import {
  BODY_LIMIT,
  MAX_AUDIO_BYTES,
  WritingError,
  isAudioType,
  polishPost,
  transcribeModel,
  transcribeNote,
  writingModel,
  type WritingLang,
} from './orgPosts.writing.js'

/**
 * Writing help in the post composer: dictate a post, and turn rough words into a
 * professional one. Only the centre's own staff may use it (it spends the centre's AI).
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

function sendWritingError(reply: FastifyReply, err: unknown) {
  if (err instanceof WritingError) {
    if (err.kind === 'unavailable')
      return reply.code(503).send({ error: err.message, code: 'AI_UNAVAILABLE' })
    if (err.kind === 'empty')
      return reply.code(422).send({ error: err.message, code: 'NOTHING_HEARD' })
    return reply.code(502).send({ error: err.message, code: 'AI_FAILED' })
  }
  return reply.code(500).send({ error: 'Internal error', code: 'AI_FAILED' })
}

export const orgPostsWritingRoute: FastifyPluginAsync = async (fastify) => {
  await fastify.register(multipart, { limits: { fileSize: MAX_AUDIO_BYTES, files: 1 } })

  // ── POST /orgs/:orgId/posts/writing/transcribe — a spoken note as text ──────
  fastify.post<{ Params: { orgId: string } }>(
    '/orgs/:orgId/posts/writing/transcribe',
    {
      config: { rateLimit: { max: 20, timeWindow: '1 minute' } },
      schema: {
        tags: ['Parent communication'],
        summary: 'Turn a spoken note (one audio file, up to 15 MB) into text for a post',
        params: orgParamsSchema,
        response: {
          200: { type: 'object', required: ['text'], properties: { text: { type: 'string' } } },
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          413: errorResponseSchema,
          422: errorResponseSchema,
          429: errorResponseSchema,
          502: errorResponseSchema,
          503: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      await requireOrgMember(request, reply, request.params.orgId)
      if (reply.sent) return

      const file = await request.file().catch(() => undefined)
      if (!file) return reply.code(400).send({ error: 'No recording', code: 'NO_AUDIO' })
      if (!isAudioType(file.mimetype)) {
        file.file.resume()
        return reply.code(400).send({ error: 'Not an audio recording', code: 'NOT_AUDIO' })
      }
      let audio: Buffer
      try {
        audio = await file.toBuffer()
      } catch {
        return reply.code(413).send({ error: 'Recording is too long', code: 'AUDIO_TOO_LARGE' })
      }
      if (audio.length === 0)
        return reply.code(400).send({ error: 'Empty recording', code: 'NO_AUDIO' })

      const startMs = Date.now()
      try {
        const text = await transcribeNote(audio, file.mimetype)
        logEvent({
          event: LogEvent.AI_GENERATION_SUCCESS,
          feature: 'post_dictation',
          model: transcribeModel(),
          endpoint: '/orgs/:orgId/posts/writing/transcribe',
          durationMs: Date.now() - startMs,
          inputLength: audio.length,
        })
        return reply.send({ text })
      } catch (err) {
        logEvent({
          event: LogEvent.AI_GENERATION_FAILED,
          feature: 'post_dictation',
          model: transcribeModel(),
          endpoint: '/orgs/:orgId/posts/writing/transcribe',
          durationMs: Date.now() - startMs,
          inputLength: audio.length,
          errorMessage:
            err instanceof WritingError
              ? (err.detail ?? err.message)
              : err instanceof Error
                ? err.message
                : 'Unknown error',
        })
        return sendWritingError(reply, err)
      }
    }
  )

  // ── POST /orgs/:orgId/posts/writing/polish — rough words to a clear post ─────
  fastify.post<{
    Params: { orgId: string }
    Body: { text: string; title?: string | null; type: PostType; language?: WritingLang }
  }>(
    '/orgs/:orgId/posts/writing/polish',
    {
      config: { rateLimit: { max: 20, timeWindow: '1 minute' } },
      schema: {
        tags: ['Parent communication'],
        summary: "Rewrite a staff member's rough words into a clear, professional post",
        params: orgParamsSchema,
        body: {
          type: 'object',
          required: ['text', 'type'],
          additionalProperties: false,
          properties: {
            text: { type: 'string', minLength: 1, maxLength: BODY_LIMIT },
            title: { type: ['string', 'null'], maxLength: 200 },
            type: { type: 'string', enum: [...POST_TYPES] },
            language: { type: 'string', enum: ['ru', 'en', 'ky'] },
          },
        },
        response: {
          200: {
            type: 'object',
            required: ['title', 'body'],
            properties: { title: { type: 'string' }, body: { type: 'string' } },
          },
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          429: errorResponseSchema,
          502: errorResponseSchema,
          503: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      await requireOrgMember(request, reply, request.params.orgId)
      if (reply.sent) return

      const text = request.body.text.trim()
      // a couple of words at least: there is nothing to rewrite in less
      if (text.length < 5) {
        return reply.code(400).send({ error: 'Write a few words first', code: 'TOO_SHORT' })
      }
      const title = request.body.title?.trim() || null

      const startMs = Date.now()
      try {
        const post = await polishPost({
          text,
          title,
          type: request.body.type,
          language: request.body.language ?? 'ru',
        })
        logEvent({
          event: LogEvent.AI_GENERATION_SUCCESS,
          feature: 'post_polish',
          model: writingModel(),
          endpoint: '/orgs/:orgId/posts/writing/polish',
          durationMs: Date.now() - startMs,
          inputLength: text.length,
        })
        return reply.send(post)
      } catch (err) {
        logEvent({
          event: LogEvent.AI_GENERATION_FAILED,
          feature: 'post_polish',
          model: writingModel(),
          endpoint: '/orgs/:orgId/posts/writing/polish',
          durationMs: Date.now() - startMs,
          inputLength: text.length,
          errorMessage:
            err instanceof WritingError
              ? (err.detail ?? err.message)
              : err instanceof Error
                ? err.message
                : 'Unknown error',
        })
        return sendWritingError(reply, err)
      }
    }
  )
}
