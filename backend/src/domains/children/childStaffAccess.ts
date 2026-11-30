import type { Firestore } from 'firebase-admin/firestore'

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

  const groups = await db.collection(`specialists/${uid}/groups`).where('orgId', '==', orgId).get()
  if (groups.empty) return false
  const parentLists = await Promise.all(
    groups.docs.map((g) => db.collection(`specialists/${uid}/groups/${g.id}/parents`).get())
  )
  return parentLists.some((list) =>
    list.docs.some((p) => ((p.data().childIds as string[]) || []).includes(childId))
  )
}
