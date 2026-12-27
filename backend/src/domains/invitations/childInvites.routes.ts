import { FastifyPluginAsync, FastifyRequest, FastifyReply } from 'fastify'
import admin from 'firebase-admin'
import { randomBytes } from 'crypto'
import { z } from 'zod'

import { getFirestore } from '../../infrastructure/database/firebase.js'
import { connectParentToOrg, isParentConnected } from '../children/children.service.js'
import { isStaffArchived } from '../children/childArchive.js'
import { requireChildAccess, requireOrgMember } from '../../infrastructure/auth/rbac.js'

/**
 * Personalized per-child invite links/QR — org staff pre-registers a child,
 * generates a token, and hands it (link or QR) to that child's parent.
 * Distinct from parentInvites (org/specialist-scoped, reusable, requires the
 * parent to already have a Nuroo account before entering a code): here the
 * child already exists server-side, the token is single-use, and the parent
 * never has to search for the org or the child themselves.
 */

const createChildInviteSchema = z.object({
  groupLabel: z.string().trim().max(100).optional(),
  expectedParentName: z.string().trim().max(200).optional(),
  relationship: z.string().trim().max(100).optional(),
  contactPhone: z
    .string()
    .trim()
    .max(50)
    .regex(/^[+\d\s\-().]*$/, 'Invalid phone format')
    .optional(),
  contactEmail: z.string().trim().max(200).email('Invalid email').optional().or(z.literal('')),
})

const orgChildParamsSchema = {
  type: 'object',
  required: ['orgId', 'childId'],
  properties: {
    orgId: { type: 'string', description: 'Organization ID' },
    childId: { type: 'string', description: 'Child ID' },
  },
} as const

const tokenParamsSchema = {
  type: 'object',
  required: ['token'],
  properties: { token: { type: 'string', description: 'Child invite token' } },
} as const

const errorResponseSchema = {
  type: 'object',
  required: ['error'],
  properties: { error: { type: 'string' } },
} as const

function generateChildInviteToken(): string {
  return randomBytes(24).toString('base64url')
}

/** Loose match helper — strips spaces/dashes/parens before comparing. */
function normalizePhoneForCompare(input: string): string {
  return input.trim().replace(/[\s\-().]/g, '')
}

/**
 * Remembers that a parent looked at this invite, for the admin Pulse funnel
 * ("sent → opened → connected"). The first open per surface keeps its timestamp;
 * every open bumps a counter.
 */
async function recordInviteOpen(
  db: admin.firestore.Firestore,
  token: string,
  invite: admin.firestore.DocumentData,
  via: 'web' | 'app'
): Promise<void> {
  const now = admin.firestore.Timestamp.now()
  const field = via === 'app' ? 'appOpened' : 'webOpened'
  await db.doc(`childInvites/${token}`).update({
    [`${field}At`]: invite[`${field}At`] ?? now,
    [`${field}Count`]: admin.firestore.FieldValue.increment(1),
  })
}

export const childInvitesRoute: FastifyPluginAsync = async (fastify) => {
  // POST /orgs/:orgId/children/:childId/invite — create or regenerate
  fastify.post<{
    Params: { orgId: string; childId: string }
    Body: z.infer<typeof createChildInviteSchema>
  }>(
    '/orgs/:orgId/children/:childId/invite',
    {
      schema: {
        tags: ['Invitations'],
        summary:
          'Create or regenerate a per-child invite link/token for a parent to claim (admins, and specialists in their branch)',
        params: orgChildParamsSchema,
        body: {
          type: 'object',
          additionalProperties: true,
          properties: {
            groupLabel: { type: 'string', maxLength: 100 },
            expectedParentName: { type: 'string', maxLength: 200 },
            relationship: { type: 'string', maxLength: 100 },
            contactPhone: { type: 'string', maxLength: 50 },
            contactEmail: { type: 'string', maxLength: 200 },
          },
        },
        response: {
          200: {
            type: 'object',
            required: ['ok', 'token', 'link'],
            properties: {
              ok: { type: 'boolean' },
              token: { type: 'string' },
              link: { type: 'string' },
            },
          },
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
          409: errorResponseSchema,
          500: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      if (!request.user) {
        return reply.code(401).send({ error: 'Unauthorized' })
      }

      // Whoever works with the child may send its parent a link: an administrator, or a
      // specialist inside their own branch. Archived children are refused here.
      const { orgId } = request.params
      const childId = await requireChildAccess(request, reply, orgId, request.params.childId)
      if (reply.sent) return

      const parsed = createChildInviteSchema.safeParse(request.body ?? {})
      if (!parsed.success) {
        return reply.code(400).send({ error: parsed.error.issues[0]?.message ?? 'Invalid request' })
      }
      const { groupLabel, expectedParentName, relationship, contactPhone, contactEmail } =
        parsed.data

      try {
        const db = getFirestore()

        const childRef = db.doc(`organizations/${orgId}/children/${childId}`)
        const childSnap = await childRef.get()
        if (!childSnap.exists) {
          return reply.code(404).send({ error: 'Child not found' })
        }
        const childData = childSnap.data()!
        // A child whose parent was disconnected can be invited again.
        if (isParentConnected(childData)) {
          return reply.code(409).send({ error: 'This child is already connected to a parent' })
        }

        // Regenerate: the old link stops working. What the old one asked of the parent (the
        // phone to match, the expected name) is kept, so a new link is never a way around it.
        const existingSnap = await db
          .collection('childInvites')
          .where('orgId', '==', orgId)
          .where('childId', '==', childId)
          .where('status', '==', 'pending')
          .get()
        const previous = existingSnap.docs[0]?.data()
        for (const doc of existingSnap.docs) {
          await doc.ref.update({ status: 'revoked' })
        }

        const token = generateChildInviteToken()
        const now = admin.firestore.Timestamp.now()

        await db.doc(`childInvites/${token}`).set({
          token,
          orgId,
          childId,
          childName: (childData.name as string) || '',
          groupLabel: groupLabel || previous?.groupLabel || null,
          expectedParentName: expectedParentName || previous?.expectedParentName || null,
          relationship: relationship || previous?.relationship || null,
          contactPhone: contactPhone || previous?.contactPhone || null,
          contactEmail: contactEmail || previous?.contactEmail || null,
          status: 'pending',
          createdAt: now,
          createdBy: request.user.uid,
          claimedAt: null,
          claimedByUid: null,
        })

        return {
          ok: true,
          token,
          link: `https://usenuroo.com/join/${token}`,
        }
      } catch (error: unknown) {
        fastify.log.error({ err: error }, 'Failed to create child invite')
        return reply
          .code(500)
          .send({ error: error instanceof Error ? error.message : 'Failed to create invite' })
      }
    }
  )

  // GET /orgs/:orgId/children/:childId/invite — current invite + status for the admin card
  fastify.get<{ Params: { orgId: string; childId: string } }>(
    '/orgs/:orgId/children/:childId/invite',
    {
      schema: {
        tags: ['Invitations'],
        summary: 'Get the current child invite link and status for the admin invite card',
        params: orgChildParamsSchema,
        response: {
          401: errorResponseSchema,
          500: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      if (!request.user) {
        return reply.code(401).send({ error: 'Unauthorized' })
      }
      const { orgId } = request.params
      const childId = await requireChildAccess(request, reply, orgId, request.params.childId)
      if (reply.sent) return

      try {
        const db = getFirestore()
        // Equality-only filters (no orderBy) so this doesn't need a composite index.
        const snap = await db
          .collection('childInvites')
          .where('orgId', '==', orgId)
          .where('childId', '==', childId)
          .where('status', 'in', ['pending', 'claimed', 'pending_review'])
          .get()

        // A claim waiting for an answer, then the link that is still open, and only last an
        // invite that was already used: that one is old news once the parent was disconnected.
        const childSnap = await db.doc(`organizations/${orgId}/children/${childId}`).get()
        const connected = isParentConnected(childSnap.data())
        const rank: Record<string, number> = { pending_review: 0, pending: 1, claimed: 2 }
        const data = snap.docs
          .map((d) => d.data())
          .filter((d) => d.status !== 'claimed' || connected)
          .sort((a, b) => (rank[a.status] ?? 9) - (rank[b.status] ?? 9))[0]

        if (!data) {
          return { ok: true, invite: null, connected }
        }

        return {
          ok: true,
          connected,
          invite: {
            token: data.token,
            link: `https://usenuroo.com/join/${data.token}`,
            status: data.status,
            groupLabel: data.groupLabel ?? null,
            createdAt: data.createdAt,
            claimedAt: data.claimedAt ?? null,
          },
        }
      } catch (error: unknown) {
        fastify.log.error({ err: error }, 'Failed to fetch child invite')
        return reply
          .code(500)
          .send({ error: error instanceof Error ? error.message : 'Failed to fetch invite' })
      }
    }
  )

  // GET /invites/child/:token — PUBLIC, whitelisted in index.ts. No sensitive data.
  fastify.get<{ Params: { token: string } }>(
    '/invites/child/:token',
    {
      schema: {
        tags: ['Invitations'],
        summary: 'Publicly fetch minimal child invite details (org name, child name, status)',
        params: tokenParamsSchema,
        querystring: {
          type: 'object',
          properties: {
            // Which surface is looking at the invite. Only when given is the open
            // recorded (the Pulse funnel); the app's post-signup claim sends nothing.
            via: { type: 'string', enum: ['web', 'app'] },
          },
        },
        response: {
          200: {
            type: 'object',
            required: ['ok', 'orgName', 'childName', 'status'],
            properties: {
              ok: { type: 'boolean' },
              orgName: { type: 'string' },
              childName: { type: 'string' },
              status: { type: 'string' },
            },
          },
          404: errorResponseSchema,
          500: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      try {
        const db = getFirestore()
        const { token } = request.params
        const inviteSnap = await db.doc(`childInvites/${token}`).get()
        if (!inviteSnap.exists) {
          return reply.code(404).send({ error: 'Invalid or expired invite' })
        }
        const inviteData = inviteSnap.data()!
        if (inviteData.status === 'revoked') {
          return reply.code(404).send({ error: 'Invalid or expired invite' })
        }

        const orgSnap = await db.doc(`organizations/${inviteData.orgId}`).get()

        const via = (request.query as { via?: 'web' | 'app' }).via
        if (via && inviteData.status === 'pending') {
          await recordInviteOpen(db, token, inviteData, via).catch((err: unknown) => {
            // Funnel bookkeeping must never break the parent's page.
            fastify.log.warn({ err }, 'Failed to record child invite open')
          })
        }

        return {
          ok: true,
          orgName: orgSnap.exists ? orgSnap.data()?.name || 'Organization' : 'Organization',
          childName: inviteData.childName || '',
          status: inviteData.status,
        }
      } catch (error: unknown) {
        fastify.log.error({ err: error }, 'Failed to fetch public child invite')
        return reply.code(500).send({ error: 'Failed to fetch invite' })
      }
    }
  )

  // POST /invites/child/:token/accept — Firebase-authed parent claims the invite
  const handleAcceptChildInvite = async (
    request: FastifyRequest<{ Params: { token: string } }>,
    reply: FastifyReply
  ) => {
    if (!request.user) {
      return reply.code(401).send({ error: 'Unauthorized' })
    }
    const { token } = request.params
    const parentUid = request.user.uid

    try {
      const db = getFirestore()
      const inviteRef = db.doc(`childInvites/${token}`)
      const inviteSnap = await inviteRef.get()
      if (!inviteSnap.exists) {
        return reply.code(404).send({ error: 'Invalid or expired invite' })
      }
      const inviteData = inviteSnap.data()!
      if (inviteData.status !== 'pending') {
        return reply.code(409).send({ error: 'This invite has already been used' })
      }

      const { orgId, childId } = inviteData as { orgId: string; childId: string }

      const orgChildRef = db.doc(`organizations/${orgId}/children/${childId}`)
      const orgChildSnap = await orgChildRef.get()
      if (!orgChildSnap.exists) {
        return reply.code(404).send({ error: 'Child not found' })
      }
      // Connected means assigned: a child whose parent was disconnected is free again,
      // and the same parent may retry an accept that did not finish.
      const existingLink = orgChildSnap.data()
      if (isParentConnected(existingLink) && existingLink?.parentUserId !== parentUid) {
        return reply.code(409).send({ error: 'This child is already connected to a parent' })
      }

      const now = admin.firestore.Timestamp.now()

      // If the org captured an expected parent phone when creating the
      // invite, require the authenticated (phone-verified) user's phone to
      // match before auto-granting access — otherwise a forwarded QR/link
      // could let the wrong family member (or stranger) connect to the
      // child. No expectedPhone on file = no added friction, same as today.
      const expectedPhone = inviteData.contactPhone as string | null
      if (expectedPhone) {
        const userSnap = await db.doc(`users/${parentUid}`).get()
        const actualPhone = userSnap.exists
          ? (userSnap.data()?.phoneNumber as string | undefined)
          : undefined
        const matches =
          !!actualPhone &&
          normalizePhoneForCompare(actualPhone) === normalizePhoneForCompare(expectedPhone)

        if (!matches) {
          await inviteRef.update({
            status: 'pending_review',
            claimedAt: now,
            claimedByUid: parentUid,
          })
          return { ok: true, status: 'pending_review', orgId, childId }
        }
      }

      if (isStaffArchived(existingLink)) {
        return reply.code(409).send({
          error: 'Ребёнок в архиве центра: попросите администратора вернуть его',
          code: 'CHILD_ARCHIVED',
        })
      }
      await orgChildRef.update({
        parentUserId: parentUid,
        assigned: true,
        assignedAt: now,
      })
      // The parent's own record and the organization's parents list, so the app
      // treats them as connected and opens the organization workspace.
      await connectParentToOrg(db, { orgId, parentUid, source: 'child_invite' })

      const childRef = db.doc(`children/${childId}`)
      const childSnap = await childRef.get()
      if (childSnap.exists) {
        await childRef.update({ updatedAt: now })
      }

      await inviteRef.update({
        status: 'claimed',
        claimedAt: now,
        claimedByUid: parentUid,
      })

      return { ok: true, status: 'claimed', orgId, childId }
    } catch (error: unknown) {
      fastify.log.error({ err: error }, 'Failed to accept child invite')
      return reply
        .code(500)
        .send({ error: error instanceof Error ? error.message : 'Failed to accept invite' })
    }
  }

  fastify.post(
    '/invites/child/:token/accept',
    {
      schema: {
        tags: ['Invitations'],
        summary: 'Claim a child invite as the authenticated parent',
        params: tokenParamsSchema,
        response: {
          200: {
            type: 'object',
            required: ['ok', 'status', 'orgId', 'childId'],
            properties: {
              ok: { type: 'boolean' },
              status: { type: 'string', enum: ['pending_review', 'claimed'] },
              orgId: { type: 'string' },
              childId: { type: 'string' },
            },
          },
          401: errorResponseSchema,
          404: errorResponseSchema,
          409: errorResponseSchema,
          500: errorResponseSchema,
        },
      },
    },
    handleAcceptChildInvite
  )

  // POST /orgs/:orgId/children/:childId/invite/review — org admin approves
  // or rejects a pending_review claim (wrong-phone match from accept above).
  fastify.post<{
    Params: { orgId: string; childId: string }
    Body: { approve: boolean }
  }>(
    '/orgs/:orgId/children/:childId/invite/review',
    {
      schema: {
        tags: ['Invitations'],
        summary: 'Approve or reject a pending child-invite claim flagged for a phone mismatch',
        params: orgChildParamsSchema,
        body: {
          type: 'object',
          additionalProperties: true,
          properties: { approve: { type: 'boolean' } },
        },
        response: {
          200: {
            type: 'object',
            required: ['ok', 'status'],
            properties: {
              ok: { type: 'boolean' },
              status: { type: 'string', enum: ['pending', 'claimed'] },
            },
          },
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
          500: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      if (!request.user) {
        return reply.code(401).send({ error: 'Unauthorized' })
      }
      const { orgId, childId } = request.params
      const member = await requireOrgMember(request, reply, orgId)
      if (reply.sent) return
      if (member.role !== 'org_admin') {
        return reply.code(403).send({ error: 'Only organization admins can review claims' })
      }

      const approve = request.body?.approve !== false

      try {
        const db = getFirestore()
        const snap = await db
          .collection('childInvites')
          .where('orgId', '==', orgId)
          .where('childId', '==', childId)
          .where('status', '==', 'pending_review')
          .get()

        if (snap.empty) {
          return reply.code(404).send({ error: 'No pending review for this child' })
        }
        const inviteDoc = snap.docs[0]
        const inviteData = inviteDoc.data()
        const claimantUid = inviteData.claimedByUid as string

        const now = admin.firestore.Timestamp.now()

        if (!approve) {
          // Reject: nothing was ever written to the child, just reopen the
          // same link for the legitimate parent to try again.
          await inviteDoc.ref.update({
            status: 'pending',
            claimedAt: null,
            claimedByUid: null,
          })
          return { ok: true, status: 'pending' }
        }

        const orgChildRef = db.doc(`organizations/${orgId}/children/${childId}`)
        if (isStaffArchived((await orgChildRef.get()).data())) {
          return reply.code(409).send({
            error: 'Ребёнок в архиве центра: попросите администратора вернуть его',
            code: 'CHILD_ARCHIVED',
          })
        }
        await orgChildRef.update({ parentUserId: claimantUid, assigned: true, assignedAt: now })
        await connectParentToOrg(db, { orgId, parentUid: claimantUid, source: 'child_invite' })

        const childRef = db.doc(`children/${childId}`)
        const childSnap = await childRef.get()
        if (childSnap.exists) {
          await childRef.update({ updatedAt: now })
        }

        await inviteDoc.ref.update({ status: 'claimed', claimedAt: now })

        return { ok: true, status: 'claimed' }
      } catch (error: unknown) {
        fastify.log.error({ err: error }, 'Failed to review child invite claim')
        return reply
          .code(500)
          .send({ error: error instanceof Error ? error.message : 'Failed to review claim' })
      }
    }
  )
}
