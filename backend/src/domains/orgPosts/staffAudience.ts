import type { FastifyReply, FastifyRequest } from 'fastify'
import type { Firestore } from 'firebase-admin/firestore'

import { requireChildAccess } from '../../infrastructure/auth/rbac.js'
import type { PostAudience } from './orgPosts.service.js'

export interface RequestedAudience {
  type: PostAudience['type']
  groupId?: string
  groupOwnerId?: string
  childId?: string
}

/**
 * Turn "who the staff member asked to address" into a verified audience, or
 * answer the request with the reason and return null.
 *
 *   org admin  -> the whole organization, any group, any assigned child
 *   specialist -> only their own groups and children they work with
 */
export async function resolveStaffAudience(
  request: FastifyRequest,
  reply: FastifyReply,
  db: Firestore,
  orgId: string,
  isAdmin: boolean,
  requested: RequestedAudience
): Promise<PostAudience | null> {
  const uid = request.user!.uid

  if (requested.type === 'organization') {
    if (!isAdmin) {
      reply.code(403).send({
        error: 'Only organization admins can post to the whole organization',
        code: 'ORG_WIDE_ADMIN_ONLY',
      })
      return null
    }
    return { type: 'organization' }
  }

  if (requested.type === 'group') {
    if (!requested.groupId) {
      reply.code(400).send({ error: 'groupId is required', code: 'GROUP_REQUIRED' })
      return null
    }
    // A specialist can only use their own groups; an admin names the owner.
    const groupOwnerId = isAdmin ? requested.groupOwnerId : uid
    if (!groupOwnerId || (!isAdmin && requested.groupOwnerId && requested.groupOwnerId !== uid)) {
      reply
        .code(403)
        .send({ error: 'You can only post to your own groups', code: 'NOT_YOUR_GROUP' })
      return null
    }
    const groupSnap = await db.doc(`specialists/${groupOwnerId}/groups/${requested.groupId}`).get()
    if (!groupSnap.exists || groupSnap.data()?.orgId !== orgId) {
      reply.code(404).send({ error: 'Group not found', code: 'GROUP_NOT_FOUND' })
      return null
    }
    return { type: 'group', groupId: requested.groupId, groupOwnerId }
  }

  if (!requested.childId) {
    reply.code(400).send({ error: 'childId is required', code: 'CHILD_REQUIRED' })
    return null
  }
  // Admin: any assigned child. Specialist: only children they work with.
  const childId = await requireChildAccess(request, reply, orgId, requested.childId)
  if (reply.sent) return null
  return { type: 'child', childId }
}
