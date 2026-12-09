import { FastifyPluginAsync, FastifyReply } from 'fastify'
import admin from 'firebase-admin'
import { z } from 'zod'

import { getFirestore } from '../../infrastructure/database/firebase.js'
import { requireOrgMember, memberBranchScope } from '../../infrastructure/auth/rbac.js'
import type { OrgMember } from '../../shared/types/domain.js'
import { checkOrgHasFeature } from '../payments/planLimits.js'

const COLLECTIONS = {
  ORG_MEMBERS: (orgId: string) => `organizations/${orgId}/members`,
  ORGANIZATIONS: 'organizations',
  SPECIALISTS: 'specialists',
  USER_ORGS: (uid: string) => `specialists/${uid}/organizations`,
} as const

const updateMemberRoleSchema = z.object({
  role: z.enum(['org_admin', 'specialist']),
})

const updateMemberDisplayNameSchema = z.object({
  orgDisplayName: z.string().max(100).nullable(),
})

const BRANCH_ROLES = ['branch_admin', 'admissions_manager', 'finance_manager', 'teacher'] as const
type BranchRole = (typeof BRANCH_ROLES)[number]
type OrgRole = 'org_admin' | 'specialist'

/**
 * A job title in a branch also decides what the person may do, so the label never lies:
 * a teacher is a specialist; the branch admin, finance and admissions managers run the
 * branch — money and leads included — as its administrators.
 */
export function roleForBranchRole(branchRole: BranchRole): OrgRole {
  return branchRole === 'teacher' ? 'specialist' : 'org_admin'
}

/** After a role change, the branch title that matches it (keeps a fitting one). */
export function branchRoleForRole(role: OrgRole, current: BranchRole | null): BranchRole | null {
  if (!current) return null
  if (roleForBranchRole(current) === role) return current
  return role === 'org_admin' ? 'branch_admin' : 'teacher'
}

const updateMemberBranchSchema = z.object({
  branchId: z.string().max(200).nullable(),
  branchRole: z.enum(BRANCH_ROLES).nullable().optional(),
})

const OWNER_LOCKED =
  'This is the owner of the organization. Hand the organization over to another admin first.'
const OTHER_BRANCH = 'You can only manage the people of your own branch.'

/**
 * Loads the person an admin wants to change and refuses (reply sent, null returned) when
 * the admin works for one branch and the person is not in it — a branch admin never
 * touches head-office staff or another branch.
 */
async function loadManagedMember(
  db: admin.firestore.Firestore,
  reply: FastifyReply,
  orgId: string,
  actor: OrgMember,
  targetUid: string
) {
  const memberRef = db.doc(`${COLLECTIONS.ORG_MEMBERS(orgId)}/${targetUid}`)
  const memberSnap = await memberRef.get()
  if (!memberSnap.exists) {
    reply.code(404).send({ error: 'Member not found' })
    return null
  }
  const scope = memberBranchScope(actor)
  if (scope && (memberSnap.data()?.branchId ?? null) !== scope) {
    reply.code(403).send({ error: OTHER_BRANCH, code: 'other_branch' })
    return null
  }
  return { memberRef, data: memberSnap.data()! }
}

async function ownerOf(db: admin.firestore.Firestore, orgId: string): Promise<string | null> {
  const snap = await db.doc(`${COLLECTIONS.ORGANIZATIONS}/${orgId}`).get()
  return (snap.data()?.createdBy as string | undefined) ?? null
}

/** Writes a role everywhere the app reads it: the member, their list of centres, their profile. */
async function writeRole(
  db: admin.firestore.Firestore,
  orgId: string,
  targetUid: string,
  role: OrgRole,
  now: admin.firestore.Timestamp
) {
  const orgSnap = await db.doc(`${COLLECTIONS.ORGANIZATIONS}/${orgId}`).get()
  await db.doc(`${COLLECTIONS.USER_ORGS(targetUid)}/${orgId}`).set(
    {
      orgId,
      orgName: orgSnap.data()?.name || orgId,
      country: orgSnap.data()?.country ?? null,
      role,
      status: 'active',
      updatedAt: now,
    },
    { merge: true }
  )
  const specialistRef = db.doc(`${COLLECTIONS.SPECIALISTS}/${targetUid}`)
  const specialistSnap = await specialistRef.get()
  if (specialistSnap.exists) {
    await specialistRef.update({ orgId, role, updatedAt: now })
  }
}

const orgIdParamsSchema = {
  type: 'object',
  required: ['orgId'],
  properties: { orgId: { type: 'string', description: 'Organization ID' } },
} as const

const orgMemberParamsSchema = {
  type: 'object',
  required: ['orgId', 'uid'],
  properties: {
    orgId: { type: 'string', description: 'Organization ID' },
    uid: { type: 'string', description: 'Member user ID' },
  },
} as const

const errorResponseSchema = {
  type: 'object',
  required: ['error'],
  properties: {
    error: { type: 'string' },
    /** machine-readable reason the page turns into a sentence: owner | other_branch */
    code: { type: 'string' },
    message: { type: 'string' },
    details: { type: 'string' },
  },
} as const

const teamMemberSchema = {
  type: 'object',
  required: [
    'uid',
    'email',
    'name',
    'orgDisplayName',
    'role',
    'joinedAt',
    'branchId',
    'branchRole',
    'isOwner',
  ],
  properties: {
    uid: { type: 'string' },
    email: { type: 'string' },
    name: { type: 'string' },
    orgDisplayName: { type: ['string', 'null'] },
    role: { type: 'string', enum: ['admin', 'specialist'] },
    joinedAt: { type: 'string', format: 'date-time' },
    branchId: { type: ['string', 'null'] },
    branchRole: { type: ['string', 'null'] },
    /** the person who owns the centre — can't be removed or demoted, only handed over */
    isOwner: { type: 'boolean' },
  },
} as const

function isActiveMember(memberData: admin.firestore.DocumentData): boolean {
  return !memberData.status || memberData.status === 'active'
}

function normalizeRole(role: string): 'admin' | 'specialist' {
  return role === 'org_admin' ? 'admin' : 'specialist'
}

function extractJoinedAt(memberData: admin.firestore.DocumentData): Date {
  return memberData.joinedAt?.toDate?.() || memberData.addedAt?.toDate?.() || new Date()
}

async function getSpecialistProfile(
  db: admin.firestore.Firestore,
  specialistUid: string
): Promise<admin.firestore.DocumentData | null> {
  const specialistRef = db.doc(`${COLLECTIONS.SPECIALISTS}/${specialistUid}`)
  const specialistSnap = await specialistRef.get()
  return specialistSnap.exists ? specialistSnap.data() || null : null
}

function transformTeamMember(
  doc: admin.firestore.QueryDocumentSnapshot,
  specialistData: admin.firestore.DocumentData | null,
  ownerUid: string | null
) {
  const memberData = doc.data()
  const specialistUid = doc.id

  return {
    uid: specialistUid,
    email: specialistData?.email || '',
    name: specialistData?.fullName || specialistData?.name || 'Unknown',
    orgDisplayName: memberData.orgDisplayName || null,
    role: normalizeRole(memberData.role) as 'admin' | 'specialist',
    joinedAt: extractJoinedAt(memberData),
    branchId: memberData.branchId ?? null,
    branchRole: memberData.branchRole ?? null,
    isOwner: ownerUid === specialistUid,
  }
}

export const teamRoute: FastifyPluginAsync = async (fastify) => {
  fastify.get<{ Params: { orgId: string } }>(
    '/orgs/:orgId/team',
    {
      schema: {
        tags: ['Organizations'],
        summary: "List an organization's active team members (org admin only)",
        params: orgIdParamsSchema,
        response: {
          200: { type: 'array', items: teamMemberSchema },
          401: errorResponseSchema,
          403: errorResponseSchema,
          500: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      try {
        const { orgId } = request.params
        const member = await requireOrgMember(request, reply, orgId)
        if (reply.sent) return

        if (member.role !== 'org_admin') {
          return reply.code(403).send({
            error: 'Only organization admins can view team members',
          })
        }

        const db = getFirestore()
        const [membersSnapshot, ownerUid] = await Promise.all([
          db.collection(COLLECTIONS.ORG_MEMBERS(orgId)).get(),
          ownerOf(db, orgId),
        ])

        // A branch admin sees the people of their branch — the ones they can manage.
        const scope = memberBranchScope(member)
        const activeMembers = membersSnapshot.docs.filter(
          (doc) => isActiveMember(doc.data()) && (!scope || (doc.data().branchId ?? null) === scope)
        )

        const teamMembers = await Promise.all(
          activeMembers.map(async (doc) => {
            const specialistUid = doc.id
            const specialistData = await getSpecialistProfile(db, specialistUid)
            return transformTeamMember(doc, specialistData, ownerUid)
          })
        )

        return teamMembers
      } catch (error: unknown) {
        const err = error as { message?: string; stack?: string }
        console.error('[TEAM] Error fetching team members:', error)
        return reply.code(500).send({
          error: 'Failed to fetch team members',
          message: err.message || 'Unknown error',
          details: process.env.NODE_ENV === 'development' ? err.stack : undefined,
        })
      }
    }
  )

  fastify.patch<{
    Params: { orgId: string; uid: string }
    Body: z.infer<typeof updateMemberRoleSchema>
  }>(
    '/orgs/:orgId/members/:uid',
    {
      schema: {
        tags: ['Organizations'],
        summary: "Update a team member's role (org admin only)",
        params: orgMemberParamsSchema,
        body: {
          type: 'object',
          required: ['role'],
          properties: { role: { type: 'string', enum: ['org_admin', 'specialist'] } },
        },
        response: {
          200: {
            type: 'object',
            required: ['ok', 'role'],
            properties: {
              ok: { type: 'boolean' },
              role: { type: 'string' },
              branchRole: { type: ['string', 'null'] },
            },
          },
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
          500: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      try {
        const { orgId, uid: targetUid } = request.params
        const member = await requireOrgMember(request, reply, orgId)
        if (reply.sent) return

        if (member.role !== 'org_admin') {
          return reply.code(403).send({ error: 'Only organization admins can update member roles' })
        }

        const currentUid = request.user!.uid
        if (targetUid === currentUid) {
          return reply.code(400).send({
            error: 'Cannot change your own role. Transfer admin rights to another member first.',
          })
        }

        const body = updateMemberRoleSchema.parse(request.body)
        const db = getFirestore()

        const target = await loadManagedMember(db, reply, orgId, member, targetUid)
        if (!target) return
        if (body.role !== 'org_admin' && (await ownerOf(db, orgId)) === targetUid) {
          return reply.code(400).send({ error: OWNER_LOCKED, code: 'owner' })
        }

        const now = admin.firestore.Timestamp.fromDate(new Date())
        const branchRole = branchRoleForRole(body.role, target.data.branchRole ?? null)
        await target.memberRef.update({ role: body.role, branchRole, updatedAt: now })
        await writeRole(db, orgId, targetUid, body.role, now)

        return { ok: true, role: body.role, branchRole }
      } catch (error: unknown) {
        const err = error as { message?: string; stack?: string }
        console.error('[TEAM] Error updating member role:', error)
        return reply.code(500).send({
          error: 'Failed to update member role',
          message: err.message || 'Unknown error',
        })
      }
    }
  )

  // Enterprise: assign a member to a branch (Branch Admin, Admissions Manager, etc.).
  // Only HQ admins (no branch scope of their own) can assign branches — a branch-scoped
  // admin can't promote members to another branch or to HQ-wide access.
  fastify.patch<{
    Params: { orgId: string; uid: string }
    Body: z.infer<typeof updateMemberBranchSchema>
  }>(
    '/orgs/:orgId/members/:uid/branch',
    {
      schema: {
        tags: ['Organizations'],
        summary: 'Assign or clear a team member’s branch (HQ org admin only)',
        params: orgMemberParamsSchema,
        body: {
          type: 'object',
          required: ['branchId'],
          properties: {
            branchId: { type: ['string', 'null'] },
            branchRole: {
              type: ['string', 'null'],
              enum: ['branch_admin', 'admissions_manager', 'finance_manager', 'teacher', null],
            },
          },
        },
        response: {
          200: {
            type: 'object',
            required: ['ok', 'branchId', 'branchRole', 'role'],
            properties: {
              ok: { type: 'boolean' },
              branchId: { type: ['string', 'null'] },
              branchRole: { type: ['string', 'null'] },
              role: { type: 'string' },
            },
          },
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
          500: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      try {
        const { orgId, uid: targetUid } = request.params
        const member = await requireOrgMember(request, reply, orgId)
        if (reply.sent) return

        if (member.role !== 'org_admin' || memberBranchScope(member)) {
          return reply.code(403).send({ error: 'Only HQ admins can assign members to a branch' })
        }

        const featureCheck = await checkOrgHasFeature(orgId, 'branches')
        if (!featureCheck.ok) {
          return reply.code(403).send({ error: featureCheck.error, upgradeRequired: true })
        }

        const body = updateMemberBranchSchema.parse(request.body)
        const db = getFirestore()

        if (body.branchId) {
          const branchSnap = await db.doc(`organizations/${orgId}/branches/${body.branchId}`).get()
          if (!branchSnap.exists) return reply.code(404).send({ error: 'Branch not found' })
        }

        if (targetUid === request.user!.uid) {
          return reply.code(400).send({ error: 'Cannot move yourself to a branch.' })
        }
        const target = await loadManagedMember(db, reply, orgId, member, targetUid)
        if (!target) return
        // The owner always runs the whole centre, never one branch.
        if (body.branchId && (await ownerOf(db, orgId)) === targetUid) {
          return reply.code(400).send({ error: OWNER_LOCKED, code: 'owner' })
        }

        const branchRole = body.branchId ? (body.branchRole ?? 'teacher') : null
        const currentRole: OrgRole = target.data.role === 'org_admin' ? 'org_admin' : 'specialist'
        // Head office keeps the role it had; in a branch the title decides it.
        const role = branchRole ? roleForBranchRole(branchRole) : currentRole
        const now = admin.firestore.Timestamp.fromDate(new Date())

        await target.memberRef.update({ branchId: body.branchId, branchRole, role, updatedAt: now })
        if (role !== currentRole) await writeRole(db, orgId, targetUid, role, now)

        return { ok: true, branchId: body.branchId, branchRole, role }
      } catch (error: unknown) {
        const err = error as { message?: string; stack?: string }
        console.error('[TEAM] Error assigning member branch:', error)
        return reply.code(500).send({
          error: 'Failed to assign member branch',
          message: err.message || 'Unknown error',
        })
      }
    }
  )

  fastify.patch<{
    Params: { orgId: string; uid: string }
    Body: z.infer<typeof updateMemberDisplayNameSchema>
  }>(
    '/orgs/:orgId/members/:uid/display-name',
    {
      schema: {
        tags: ['Organizations'],
        summary: "Update a team member's organization-specific display name (org admin only)",
        params: orgMemberParamsSchema,
        body: {
          type: 'object',
          required: ['orgDisplayName'],
          properties: { orgDisplayName: { type: ['string', 'null'] } },
        },
        response: {
          200: {
            type: 'object',
            required: ['ok', 'orgDisplayName'],
            properties: { ok: { type: 'boolean' }, orgDisplayName: { type: ['string', 'null'] } },
          },
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
          500: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      try {
        const { orgId, uid: targetUid } = request.params
        const member = await requireOrgMember(request, reply, orgId)
        if (reply.sent) return

        if (member.role !== 'org_admin') {
          return reply
            .code(403)
            .send({ error: 'Only organization admins can update member display names' })
        }

        const body = updateMemberDisplayNameSchema.parse(request.body)
        const db = getFirestore()

        const target = await loadManagedMember(db, reply, orgId, member, targetUid)
        if (!target) return

        const now = admin.firestore.Timestamp.fromDate(new Date())
        await target.memberRef.update({
          orgDisplayName: body.orgDisplayName ?? admin.firestore.FieldValue.delete(),
          updatedAt: now,
        })

        return { ok: true, orgDisplayName: body.orgDisplayName }
      } catch (error: unknown) {
        const err = error as { message?: string; stack?: string }
        console.error('[TEAM] Error updating member display name:', error)
        return reply.code(500).send({
          error: 'Failed to update member display name',
          message: err.message || 'Unknown error',
        })
      }
    }
  )

  fastify.delete<{ Params: { orgId: string; uid: string } }>(
    '/orgs/:orgId/members/:uid',
    {
      schema: {
        tags: ['Organizations'],
        summary: 'Remove (deactivate) a team member from an organization (org admin only)',
        params: orgMemberParamsSchema,
        response: {
          200: { type: 'object', required: ['ok'], properties: { ok: { type: 'boolean' } } },
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
          500: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      try {
        const { orgId, uid: targetUid } = request.params
        const member = await requireOrgMember(request, reply, orgId)
        if (reply.sent) return

        if (member.role !== 'org_admin') {
          return reply.code(403).send({ error: 'Only organization admins can remove members' })
        }

        const currentUid = request.user!.uid
        if (targetUid === currentUid) {
          return reply.code(400).send({
            error: 'Cannot remove yourself. Transfer admin rights to another member first.',
          })
        }

        const db = getFirestore()

        const target = await loadManagedMember(db, reply, orgId, member, targetUid)
        if (!target) return
        // Removing the owner would not hold (they are let back in as the owner) — say so.
        if ((await ownerOf(db, orgId)) === targetUid) {
          return reply.code(400).send({ error: OWNER_LOCKED, code: 'owner' })
        }

        await target.memberRef.update({
          status: 'inactive',
          removedAt: admin.firestore.Timestamp.fromDate(new Date()),
          removedBy: currentUid,
        })
        await db.doc(`${COLLECTIONS.USER_ORGS(targetUid)}/${orgId}`).set(
          {
            status: 'inactive',
            removedAt: admin.firestore.Timestamp.fromDate(new Date()),
            removedBy: currentUid,
          },
          { merge: true }
        )

        const specialistRef = db.doc(`${COLLECTIONS.SPECIALISTS}/${targetUid}`)
        const specialistSnap = await specialistRef.get()
        if (specialistSnap.exists) {
          await specialistRef.update({
            orgId: admin.firestore.FieldValue.delete(),
            role: admin.firestore.FieldValue.delete(),
            updatedAt: admin.firestore.Timestamp.fromDate(new Date()),
          })
        }

        return { ok: true }
      } catch (error: unknown) {
        const err = error as { message?: string; stack?: string }
        console.error('[TEAM] Error removing member:', error)
        return reply.code(500).send({
          error: 'Failed to remove member',
          message: err.message || 'Unknown error',
        })
      }
    }
  )
}
