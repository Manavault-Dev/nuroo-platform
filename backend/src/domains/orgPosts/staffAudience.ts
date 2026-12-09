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
 * Every staff member — administrator or specialist — may address the whole organization, any of
 * its groups and any child on the roster (founder's decision, Dec 2026). A group is named with
 * its owner; without one, the caller's own group is meant.
 */
export async function resolveStaffAudience(
  request: FastifyRequest,
  reply: FastifyReply,
  db: Firestore,
  orgId: string,
  requested: RequestedAudience
): Promise<PostAudience | null> {
  const uid = request.user!.uid

  if (requested.type === 'organization') return { type: 'organization' }

  if (requested.type === 'group') {
    if (!requested.groupId) {
      reply.code(400).send({ error: 'groupId is required', code: 'GROUP_REQUIRED' })
      return null
    }
    const groupOwnerId = requested.groupOwnerId || uid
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
  // any child on the roster (inside the caller's branch)
  const childId = await requireChildAccess(request, reply, orgId, requested.childId)
  if (reply.sent) return null
  return { type: 'child', childId }
}
