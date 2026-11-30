import type { FastifyPluginAsync } from 'fastify'

import { getFirestore } from '../../infrastructure/database/firebase.js'
import { requireOrgAdmin } from '../../infrastructure/auth/rbac.js'
import { writeAudit } from '../../infrastructure/audit/audit.js'
import { listConsents } from './orgPosts.consent.js'

const errorResponseSchema = {
  type: 'object',
  required: ['error'],
  additionalProperties: true,
  properties: { error: { type: 'string' }, code: { type: 'string' } },
} as const

/**
 * Photo consent records. Only an org admin can change them: the record says
 * "the family agreed", and that statement is the organization's to make.
 */
export const photoConsentRoute: FastifyPluginAsync = async (fastify) => {
  // ── GET /orgs/:orgId/photo-consents ────────────────────────────────────────
  fastify.get<{ Params: { orgId: string } }>(
    '/orgs/:orgId/photo-consents',
    {
      schema: {
        tags: ['Parent communication'],
        summary: 'Photo consent status of every child in the organization (admin)',
        params: { type: 'object', required: ['orgId'], properties: { orgId: { type: 'string' } } },
        response: {
          200: {
            type: 'object',
            required: ['children', 'total', 'granted'],
            additionalProperties: true,
            properties: {
              children: { type: 'array', items: { type: 'object', additionalProperties: true } },
              total: { type: 'integer' },
              granted: { type: 'integer' },
            },
          },
          401: errorResponseSchema,
          403: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const { orgId } = request.params
      await requireOrgAdmin(request, reply, orgId)
      if (reply.sent) return

      reply.header('Cache-Control', 'private, no-store')
      const children = await listConsents(getFirestore(), orgId)
      return { children, total: children.length, granted: children.filter((c) => c.granted).length }
    }
  )

  // ── PUT /orgs/:orgId/children/:childId/photo-consent ───────────────────────
  fastify.put<{
    Params: { orgId: string; childId: string }
    Body: { granted: boolean; note?: string }
  }>(
    '/orgs/:orgId/children/:childId/photo-consent',
    {
      schema: {
        tags: ['Parent communication'],
        summary: 'Record or withdraw the family’s consent to photos of this child (admin)',
        params: {
          type: 'object',
          required: ['orgId', 'childId'],
          properties: { orgId: { type: 'string' }, childId: { type: 'string' } },
        },
        body: {
          type: 'object',
          required: ['granted'],
          additionalProperties: false,
          properties: {
            granted: { type: 'boolean' },
            note: { type: 'string', maxLength: 300 },
          },
        },
        response: {
          200: {
            type: 'object',
            required: ['ok', 'granted'],
            properties: { ok: { type: 'boolean' }, granted: { type: 'boolean' } },
          },
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const { orgId, childId } = request.params
      await requireOrgAdmin(request, reply, orgId)
      if (reply.sent) return

      const db = getFirestore()
      const ref = db.doc(`organizations/${orgId}/children/${childId}`)
      const snap = await ref.get()
      if (!snap.exists || snap.data()?.assigned !== true) {
        return reply.code(404).send({ error: 'Child not found', code: 'CHILD_NOT_FOUND' })
      }

      const uid = request.user!.uid
      const before = snap.data()?.photoConsent?.granted === true
      await ref.update({
        photoConsent: {
          granted: request.body.granted,
          recordedBy: uid,
          recordedAt: new Date(),
          note: request.body.note?.trim() || null,
        },
      })

      writeAudit({
        db,
        orgId,
        entityType: 'organization',
        entityId: childId,
        action: 'child.photo_consent_changed',
        actorId: uid,
        actorRole: 'org_admin',
        before: { granted: before },
        after: { granted: request.body.granted },
      })

      return { ok: true, granted: request.body.granted }
    }
  )
}
