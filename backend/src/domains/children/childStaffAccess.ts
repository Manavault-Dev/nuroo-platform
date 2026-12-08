import type { Firestore } from 'firebase-admin/firestore'

import { childIdsInGroupsOf } from '../groups/groupRoster.js'

/**
 * May this specialist change this child's information? Only if the child is theirs: assigned
 * to them directly, or in one of their groups. An administrator may change any child of the
 * organization (decided by the caller). Same rule as everywhere a specialist reaches a child.
 */
export async function isSpecialistAssignedToChild(
  db: Firestore,
  uid: string,
  orgId: string,
  childId: string
): Promise<boolean> {
  const childSnap = await db.doc(`organizations/${orgId}/children/${childId}`).get()
  const child = childSnap.data()
  if (!childSnap.exists || child?.assigned !== true) return false
  if (child.assignedSpecialistId === uid) return true
  return (await childIdsInGroupsOf(db, uid, orgId)).has(childId)
}
