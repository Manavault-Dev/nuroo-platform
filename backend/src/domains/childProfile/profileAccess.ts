import type { FastifyReply, FastifyRequest } from 'fastify'
import { getFirestore } from '../../infrastructure/database/firebase.js'
import { memberBranchScope, requireOrgMember } from '../../infrastructure/auth/rbac.js'
import { visibleChildren, type OrgChild } from '../finance/attendanceBoard.js'
import { getSpecialistDisplayName } from '../groups/groups.service.js'

export const childParams = {
  type: 'object',
  required: ['orgId', 'childId'],
  properties: { orgId: { type: 'string' }, childId: { type: 'string' } },
} as const

export const itemParams = {
  type: 'object',
  required: ['orgId', 'childId', 'itemId'],
  properties: {
    orgId: { type: 'string' },
    childId: { type: 'string' },
    itemId: { type: 'string' },
  },
} as const

/**
 * The member, when they may see this child's profile: an administrator (inside their branch) or
 * a specialist for a child of theirs. Anyone else is turned away; a child outside their reach
 * looks as if it does not exist.
 */
export async function childAccess(
  request: FastifyRequest,
  reply: FastifyReply,
  orgId: string,
  childId: string
) {
  const member = await requireOrgMember(request, reply, orgId)
  if (reply.sent) return null
  if (!['org_admin', 'specialist'].includes(member.role)) {
    reply.code(403).send({ error: 'Only admins and specialists can do this', code: 'FORBIDDEN' })
    return null
  }
  const branchScope = memberBranchScope(member)
  const children = await visibleChildren(getFirestore(), orgId, member, branchScope)
  const child = children.get(childId)
  if (child) return { member, child, isAdmin: member.role === 'org_admin', archived: false }

  // A child in the archive: its administrators read the history; nobody adds to it.
  if (member.role === 'org_admin') {
    const archived = await archivedChild(orgId, childId, branchScope)
    if (archived && request.method !== 'GET') {
      reply.code(409).send({
        error: 'Ребёнок в архиве: верните его, чтобы вносить изменения',
        code: 'CHILD_ARCHIVED',
      })
      return null
    }
    if (archived) return { member, child: archived, isAdmin: true, archived: true }
  }
  reply.code(404).send({ error: 'Child not found', code: 'CHILD_NOT_FOUND' })
  return null
}

/** The child, when it is in the organization's archive and inside the branch. */
async function archivedChild(
  orgId: string,
  childId: string,
  branchScope: string | null
): Promise<OrgChild | null> {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(childId)) return null
  const snap = await getFirestore().doc(`organizations/${orgId}/children/${childId}`).get()
  const data = snap.data()
  if (!snap.exists || !data || data.assigned !== false || data.isDemo === true) return null
  const branchId = (data.branchId as string | null | undefined) ?? null
  if (branchScope && branchId !== branchScope) return null
  return {
    id: snap.id,
    name: String(data.childName || data.name || '') || 'Без имени',
    branchId,
    assignedSpecialistId: (data.assignedSpecialistId as string | null | undefined) ?? null,
    vacation: null,
  }
}

/** A name for the author of a record: their specialist name, else the start of their email. */
export async function authorNameOf(request: FastifyRequest, uid: string): Promise<string> {
  const db = getFirestore()
  const snap = await db.doc(`specialists/${uid}`).get()
  if (snap.exists) return await getSpecialistDisplayName(db, uid)
  const email = request.user?.email
  return email ? email.split('@')[0] : uid.slice(0, 8)
}
