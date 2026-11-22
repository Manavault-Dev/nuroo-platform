import { randomInt } from 'crypto'
import type { FastifyPluginAsync } from 'fastify'
import admin from 'firebase-admin'

import { writeAudit } from '../../infrastructure/audit/audit.js'
import { getFirestore } from '../../infrastructure/database/firebase.js'
import {
  OWNERSHIP_TRANSFER_TYPE,
  TRANSFER_CODE_TTL_DAYS,
  canTransferOrg,
} from './orgTransfer.service.js'

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const RATE_TRANSFER = { max: 10, timeWindow: '1 minute' }

const orgIdParamsSchema = {
  type: 'object',
  required: ['orgId'],
  properties: { orgId: { type: 'string', description: 'Organization ID' } },
} as const

const errorResponseSchema = {
  type: 'object',
  required: ['error'],
  properties: { error: { type: 'string' } },
} as const

const transferResponseSchema = {
  type: 'object',
  required: ['ok', 'transfer'],
  properties: {
    ok: { type: 'boolean' },
    transfer: {
      type: ['object', 'null'],
      properties: {
        code: { type: 'string' },
        expiresAt: { type: 'string', format: 'date-time' },
      },
    },
  },
} as const

function generateCode(): string {
  let code = ''
  for (let i = 0; i < 8; i++) code += CODE_ALPHABET.charAt(randomInt(0, CODE_ALPHABET.length))
  return code
}

/**
 * One-time ownership hand-over codes. Creating, viewing and cancelling happen
 * here; redeeming goes through POST /invites/accept, the same code field a new
 * owner already uses to join an organization, so no separate sign-up path is
 * needed (see orgTransfer.service.ts for what redeeming does).
 */
export const orgTransferRoute: FastifyPluginAsync = async (fastify) => {
  async function findActiveTransfers(orgId: string) {
    const db = getFirestore()
    const snap = await db
      .collection('invites')
      .where('orgId', '==', orgId)
      .where('type', '==', OWNERSHIP_TRANSFER_TYPE)
      .where('isActive', '==', true)
      .get()
    const now = new Date()
    return snap.docs.filter((d) => {
      const expiresAt = d.data().expiresAt as admin.firestore.Timestamp | undefined
      return !expiresAt || expiresAt.toDate() > now
    })
  }

  // Loads the org and checks the caller may hand it over; replies and returns null otherwise.
  async function authorize(
    request: { user?: { uid: string } },
    reply: { code: (n: number) => { send: (b: unknown) => unknown } },
    orgId: string
  ) {
    if (!request.user) {
      reply.code(401).send({ error: 'Unauthorized' })
      return null
    }
    const db = getFirestore()
    const orgSnap = await db.doc(`organizations/${orgId}`).get()
    if (!orgSnap.exists) {
      reply.code(404).send({ error: 'Organization not found' })
      return null
    }
    const allowed = await canTransferOrg(db, orgId, request.user.uid, orgSnap.data()!)
    if (!allowed) {
      reply.code(403).send({ error: 'Only the organization owner can transfer it' })
      return null
    }
    return { db, uid: request.user.uid }
  }

  fastify.get<{ Params: { orgId: string } }>(
    '/orgs/:orgId/transfer',
    {
      config: { rateLimit: RATE_TRANSFER },
      schema: {
        tags: ['Organizations'],
        summary: 'Current pending ownership-transfer code for an organization (owner only)',
        params: orgIdParamsSchema,
        response: {
          200: transferResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const { orgId } = request.params
      const ctx = await authorize(request, reply, orgId)
      if (!ctx) return

      const [pending] = await findActiveTransfers(orgId)
      return {
        ok: true,
        transfer: pending
          ? {
              code: pending.id,
              expiresAt: (pending.data().expiresAt as admin.firestore.Timestamp)
                .toDate()
                .toISOString(),
            }
          : null,
      }
    }
  )

  fastify.post<{ Params: { orgId: string } }>(
    '/orgs/:orgId/transfer',
    {
      config: { rateLimit: RATE_TRANSFER },
      schema: {
        tags: ['Organizations'],
        summary:
          'Create a one-time ownership-transfer code (owner only). Replaces any earlier code.',
        params: orgIdParamsSchema,
        response: {
          200: transferResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
          500: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const { orgId } = request.params
      const ctx = await authorize(request, reply, orgId)
      if (!ctx) return
      const { db, uid } = ctx

      // Only one live code per organization: issuing a new one revokes the old.
      for (const old of await findActiveTransfers(orgId)) {
        await old.ref.update({ isActive: false, revokedAt: admin.firestore.Timestamp.now() })
      }

      const expiresAt = new Date()
      expiresAt.setDate(expiresAt.getDate() + TRANSFER_CODE_TTL_DAYS)

      let code = ''
      for (let attempt = 0; attempt < 5; attempt++) {
        const candidate = generateCode()
        if (!(await db.doc(`invites/${candidate}`).get()).exists) {
          code = candidate
          break
        }
      }
      if (!code) return reply.code(500).send({ error: 'Could not generate a transfer code' })

      await db.doc(`invites/${code}`).set({
        orgId,
        role: 'org_admin',
        type: OWNERSHIP_TRANSFER_TYPE,
        transferFrom: uid,
        isActive: true,
        maxUses: 1,
        usedCount: 0,
        expiresAt: admin.firestore.Timestamp.fromDate(expiresAt),
        createdBy: uid,
        createdAt: admin.firestore.Timestamp.now(),
      })

      writeAudit({
        db,
        orgId,
        entityType: 'organization',
        entityId: orgId,
        action: 'organization.transfer_created',
        actorId: uid,
        actorRole: 'org_admin',
        after: { expiresAt: expiresAt.toISOString() },
      })

      return { ok: true, transfer: { code, expiresAt: expiresAt.toISOString() } }
    }
  )

  fastify.delete<{ Params: { orgId: string } }>(
    '/orgs/:orgId/transfer',
    {
      config: { rateLimit: RATE_TRANSFER },
      schema: {
        tags: ['Organizations'],
        summary: 'Cancel the pending ownership-transfer code (owner only)',
        params: orgIdParamsSchema,
        response: {
          200: { type: 'object', required: ['ok'], properties: { ok: { type: 'boolean' } } },
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const { orgId } = request.params
      const ctx = await authorize(request, reply, orgId)
      if (!ctx) return
      const { db, uid } = ctx

      for (const pending of await findActiveTransfers(orgId)) {
        await pending.ref.update({ isActive: false, revokedAt: admin.firestore.Timestamp.now() })
      }

      writeAudit({
        db,
        orgId,
        entityType: 'organization',
        entityId: orgId,
        action: 'organization.transfer_cancelled',
        actorId: uid,
        actorRole: 'org_admin',
      })

      return { ok: true }
    }
  )
}
