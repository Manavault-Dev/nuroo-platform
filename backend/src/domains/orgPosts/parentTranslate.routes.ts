import type { FastifyPluginAsync } from 'fastify'

import { getFirestore } from '../../infrastructure/database/firebase.js'
import {
  canParentSee,
  getParentChildIds,
  makeParentContext,
  postsPath,
} from './orgPosts.service.js'
import {
  TRANSLATION_LANGS,
  TranslationError,
  getOrCreateTranslation,
  type TranslationLang,
} from './orgPosts.translate.js'

const errorResponseSchema = {
  type: 'object',
  required: ['error'],
  additionalProperties: true,
  properties: { error: { type: 'string' }, code: { type: 'string' } },
} as const

/**
 * A parent asks for a post in another language. Same gate as reading the post:
 * if it is not for this family it does not exist.
 */
export const parentTranslateRoute: FastifyPluginAsync = async (fastify) => {
  fastify.post<{ Params: { orgId: string; postId: string }; Body: { lang: TranslationLang } }>(
    '/orgs/:orgId/parent/feed/:postId/translate',
    {
      config: { rateLimit: { max: 30, timeWindow: '1 minute' } },
      schema: {
        tags: ['Parent communication'],
        summary: 'Translate a news item into ru, en or ky',
        params: {
          type: 'object',
          required: ['orgId', 'postId'],
          properties: { orgId: { type: 'string' }, postId: { type: 'string' } },
        },
        body: {
          type: 'object',
          required: ['lang'],
          additionalProperties: false,
          properties: { lang: { type: 'string', enum: [...TRANSLATION_LANGS] } },
        },
        response: {
          200: {
            type: 'object',
            required: ['lang', 'body', 'alreadyInTarget'],
            properties: {
              lang: { type: 'string' },
              title: { type: ['string', 'null'] },
              body: { type: 'string' },
              alreadyInTarget: { type: 'boolean' },
              cached: { type: 'boolean' },
            },
          },
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
          502: errorResponseSchema,
          503: errorResponseSchema,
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
      const post = snap.data()
      if (
        !snap.exists ||
        !post ||
        !(await canParentSee(db, orgId, post, makeParentContext(request.user.uid, childIds)))
      ) {
        return reply.code(404).send({ error: 'Post not found', code: 'POST_NOT_FOUND' })
      }

      try {
        const result = await getOrCreateTranslation(
          db,
          orgId,
          postId,
          { title: (post.title as string | null) ?? null, body: String(post.body ?? '') },
          request.body.lang
        )
        reply.header('Cache-Control', 'private, no-store')
        return { lang: request.body.lang, ...result }
      } catch (err) {
        if (err instanceof TranslationError) {
          // Never log the text itself — only that it failed.
          request.log.warn({ orgId, postId, kind: err.kind }, 'Post translation failed')
          return err.kind === 'unavailable'
            ? reply
                .code(503)
                .send({ error: 'Translation is not available', code: 'TRANSLATION_UNAVAILABLE' })
            : reply
                .code(502)
                .send({ error: 'Translation failed, try again', code: 'TRANSLATION_FAILED' })
        }
        throw err
      }
    }
  )
}
