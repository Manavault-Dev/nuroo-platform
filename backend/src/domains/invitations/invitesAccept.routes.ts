import { FastifyPluginAsync } from 'fastify'
import admin from 'firebase-admin'
import { z } from 'zod'

import { writeAudit } from '../../infrastructure/audit/audit.js'
import { getFirestore } from '../../infrastructure/database/firebase.js'
import {
  OWNERSHIP_TRANSFER_TYPE,
  completeOwnershipTransfer,
} from '../organizations/orgTransfer.service.js'
import { checkOrgCanAddSpecialist } from '../payments/planLimits.js'
import { dispatch } from '../../modules/notifications/index.js'

const COLLECTIONS = {
  INVITES: 'invites',
  ORGANIZATIONS: 'organizations',
  ORG_MEMBERS: (orgId: string) => `organizations/${orgId}/members`,
  SPECIALISTS: 'specialists',
} as const

const acceptInviteSchema = z.object({
  code: z.string().min(1).max(20),
})

const errorResponseSchema = {
  type: 'object',
  required: ['error'],
  properties: { error: { type: 'string' } },
} as const

function normalizeInviteCode(code: string): string {
  return code.trim().toUpperCase()
}

function validateInviteActive(isActive: boolean | undefined): boolean {
  return isActive !== false
}

function validateInviteExpiration(expiresAt: admin.firestore.Timestamp | undefined): boolean {
  if (!expiresAt) return true
  return new Date() <= expiresAt.toDate()
}

function validateInviteUsage(usedCount: number, maxUses: number | undefined): boolean {
  if (!maxUses) return true
  return usedCount < maxUses
}

function normalizeRole(role: string): 'org_admin' | 'specialist' {
  return role === 'org_admin' ? 'org_admin' : 'specialist'
}

function buildMemberData(
  uid: string,
  role: string,
  now: Date,
  invite: admin.firestore.DocumentData
) {
  return {
    uid,
    role: normalizeRole(role),
    status: 'active',
    joinedAt: admin.firestore.Timestamp.fromDate(now),
    // invited by a branch admin: joins that branch only
    ...(typeof invite.branchId === 'string' && invite.branchId
      ? { branchId: invite.branchId, branchRole: invite.branchRole ?? null }
      : {}),
  }
}

function buildSpecialistData(
  uid: string,
  email: string | undefined,
  orgId: string,
  role: string,
  now: Date
) {
  return {
    uid,
    email: email || '',
    fullName: '',
    orgId,
    role: normalizeRole(role),
    createdAt: admin.firestore.Timestamp.fromDate(now),
    updatedAt: admin.firestore.Timestamp.fromDate(now),
  }
}

export const invitesAcceptRoute: FastifyPluginAsync = async (fastify) => {
  // GET /invites/preview/:code — public. Lets the registration page tell a
  // would-be specialist WHERE they are being invited (organization name and
  // role) before they create an account. Only the organization's public name
  // and the role are returned; every failure is the same 404 so the endpoint
  // cannot be used to tell which codes exist, are expired or are used up.
  fastify.get<{ Params: { code: string } }>(
    '/invites/preview/:code',
    {
      config: { rateLimit: { max: 30, timeWindow: '1 minute' } },
      schema: {
        tags: ['Invitations'],
        summary: 'Preview a staff invite code (organization name and role) before signing up',
        params: {
          type: 'object',
          required: ['code'],
          properties: { code: { type: 'string', minLength: 1, maxLength: 20 } },
        },
        response: {
          200: {
            type: 'object',
            required: ['ok', 'orgName', 'role'],
            properties: {
              ok: { type: 'boolean' },
              orgName: { type: 'string' },
              role: { type: 'string', enum: ['org_admin', 'specialist'] },
            },
          },
          404: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const notFound = () => reply.code(404).send({ error: 'Invalid or expired invite' })
      const db = getFirestore()
      const code = normalizeInviteCode(request.params.code)

      const inviteSnap = await db.doc(`${COLLECTIONS.INVITES}/${code}`).get()
      if (!inviteSnap.exists) return notFound()

      const invite = inviteSnap.data()!
      if (
        !validateInviteActive(invite.isActive) ||
        !validateInviteExpiration(invite.expiresAt) ||
        !validateInviteUsage(invite.usedCount || 0, invite.maxUses) ||
        typeof invite.orgId !== 'string'
      ) {
        return notFound()
      }

      const orgSnap = await db.doc(`${COLLECTIONS.ORGANIZATIONS}/${invite.orgId}`).get()
      if (!orgSnap.exists || !orgSnap.data()?.isActive) return notFound()

      return {
        ok: true,
        orgName: (orgSnap.data()?.name as string) || '',
        role: normalizeRole(invite.role),
      }
    }
  )

  fastify.post<{ Body: z.infer<typeof acceptInviteSchema> }>(
    '/invites/accept',
    {
      schema: {
        tags: ['Invitations'],
        summary: 'Accept a staff invite code and join the organization as a specialist/org_admin',
        body: {
          type: 'object',
          required: ['code'],
          additionalProperties: true,
          properties: { code: { type: 'string', minLength: 1, maxLength: 20 } },
        },
        response: {
          200: {
            type: 'object',
            required: ['ok', 'orgId', 'role'],
            properties: {
              ok: { type: 'boolean' },
              orgId: { type: 'string' },
              role: { type: 'string' },
              message: { type: 'string' },
              orgName: { type: 'string' },
            },
          },
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      if (!request.user) {
        return reply.code(401).send({ error: 'Unauthorized' })
      }

      const db = getFirestore()
      const { uid, email } = request.user
      const body = acceptInviteSchema.parse(request.body)
      const code = normalizeInviteCode(body.code)
      const now = new Date()

      const inviteRef = db.doc(`${COLLECTIONS.INVITES}/${code}`)
      const inviteSnap = await inviteRef.get()

      if (!inviteSnap.exists) {
        return reply.code(404).send({ error: 'Invalid invite code' })
      }

      const inviteData = inviteSnap.data()!

      if (!validateInviteActive(inviteData.isActive)) {
        return reply.code(400).send({
          error: 'Invite code is no longer active',
        })
      }

      if (!validateInviteExpiration(inviteData.expiresAt)) {
        return reply.code(400).send({ error: 'Invite code has expired' })
      }

      if (!validateInviteUsage(inviteData.usedCount || 0, inviteData.maxUses)) {
        return reply.code(400).send({
          error: 'Invite code has reached maximum uses',
        })
      }

      const { orgId, role } = inviteData

      const orgRef = db.doc(`${COLLECTIONS.ORGANIZATIONS}/${orgId}`)
      const orgSnap = await orgRef.get()

      if (!orgSnap.exists) {
        return reply.code(404).send({ error: 'Organization not found' })
      }

      const orgData = orgSnap.data()!

      if (!orgData.isActive) {
        return reply.code(400).send({ error: 'Organization is not active' })
      }

      // Ownership hand-over: the redeemer becomes org_admin and the sender is
      // removed in one step (never counts against the specialist limit — the
      // number of admins does not grow).
      if (inviteData.type === OWNERSHIP_TRANSFER_TYPE) {
        const result = await completeOwnershipTransfer(db, {
          code,
          orgId,
          toUid: uid,
          toEmail: email,
        })
        if ('error' in result) {
          return reply.code(result.code).send({ error: result.error })
        }
        writeAudit({
          db,
          orgId,
          entityType: 'organization',
          entityId: orgId,
          action: 'organization.transfer_accepted',
          actorId: uid,
          actorRole: 'org_admin',
          after: { from: inviteData.transferFrom, to: uid },
        })
        return {
          ok: true,
          orgId,
          role: 'org_admin',
          orgName: orgData.name,
          message: 'Organization ownership transferred',
        }
      }

      const memberRef = db.doc(`${COLLECTIONS.ORG_MEMBERS(orgId)}/${uid}`)
      const memberSnap = await memberRef.get()

      if (memberSnap.exists) {
        const memberData = memberSnap.data()!
        if (memberData.status === 'active') {
          await db.doc(`${COLLECTIONS.SPECIALISTS}/${uid}/organizations/${orgId}`).set(
            {
              orgId,
              orgName: orgData.name || orgId,
              country: orgData.country ?? null,
              role: memberData.role || normalizeRole(role),
              status: 'active',
              updatedAt: admin.firestore.Timestamp.now(),
            },
            { merge: true }
          )
          return {
            ok: true,
            orgId,
            role: memberData.role,
            message: 'Already a member of this organization',
          }
        }
      }

      if (role === 'org_admin' || role === 'specialist') {
        const canAdd = await checkOrgCanAddSpecialist(orgId)
        if (!canAdd.ok) {
          return reply.code(403).send({ error: canAdd.error ?? 'Cannot add specialist.' })
        }
        await memberRef.set(buildMemberData(uid, role, now, inviteData))

        await db.doc(`${COLLECTIONS.SPECIALISTS}/${uid}/organizations/${orgId}`).set({
          orgId,
          orgName: orgData.name || orgId,
          country: orgData.country ?? null,
          role: normalizeRole(role),
          status: 'active',
          updatedAt: admin.firestore.Timestamp.fromDate(now),
        })

        const specialistRef = db.doc(`${COLLECTIONS.SPECIALISTS}/${uid}`)
        const specialistSnap = await specialistRef.get()

        if (specialistSnap.exists) {
          await specialistRef.update({
            orgId,
            role: normalizeRole(role),
            updatedAt: admin.firestore.Timestamp.fromDate(now),
          })
        } else {
          await specialistRef.set(buildSpecialistData(uid, email, orgId, role, now))
        }
      } else if (role === 'parent') {
        return reply.code(400).send({
          error:
            'Parent invites cannot be accepted through this endpoint. Parents are contact-only and do not authenticate. Please contact your organization admin to add parent contacts.',
        })
      } else {
        return reply.code(400).send({ error: 'Invalid role in invite' })
      }

      await inviteRef.update({
        usedCount: admin.firestore.FieldValue.increment(1),
      })

      // Notify org admins that a specialist joined (fire-and-forget)
      const specialistDisplayName =
        (await db.doc(`${COLLECTIONS.SPECIALISTS}/${uid}`).get()).data()?.fullName || ''
      db.collection(`${COLLECTIONS.ORG_MEMBERS(orgId)}`)
        .where('role', '==', 'org_admin')
        .get()
        .then((adminSnap) => {
          adminSnap.docs.forEach((adminDoc) => {
            const adminUid: string = adminDoc.data().uid || adminDoc.id
            if (adminUid !== uid) {
              dispatch({
                userId: adminUid,
                orgId,
                role: 'admin',
                type: 'specialist_joined',
                category: 'organizationUpdates',
                title: 'New specialist joined',
                body: `${specialistDisplayName} joined your organization.`,
                metadata: { specialistId: uid, orgId },
                dedupKey: `specialist_joined:${uid}:${orgId}`,
              }).catch(() => {})
            }
          })
        })
        .catch(() => {})

      return {
        ok: true,
        orgId,
        role,
        orgName: orgData.name,
      }
    }
  )
}
