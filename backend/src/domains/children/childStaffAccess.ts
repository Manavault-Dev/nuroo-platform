import type { Firestore } from 'firebase-admin/firestore'

/**
 * May this specialist change this child's information? Yes for any child on the organization's
 * roster — a specialist works with every child of the centre, like an administrator (founder's
 * decision, Dec 2026) — inside their branch when they belong to one.
 */
export async function isSpecialistAssignedToChild(
  db: Firestore,
  uid: string,
  orgId: string,
  childId: string
): Promise<boolean> {
  const [childSnap, memberSnap] = await Promise.all([
    db.doc(`organizations/${orgId}/children/${childId}`).get(),
    db.doc(`organizations/${orgId}/members/${uid}`).get(),
  ])
  const child = childSnap.data()
  if (!childSnap.exists || child?.assigned !== true) return false
  const branch = (memberSnap.data()?.branchId as string | null | undefined) ?? null
  return !branch || (child.branchId ?? null) === branch
}
