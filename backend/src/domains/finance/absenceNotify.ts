/**
 * Tells a parent that their child was marked absent today. Only today: fixing an earlier day
 * is bookkeeping, not news. Callers pass children whose mark has just become "absent".
 */
import type { Firestore } from 'firebase-admin/firestore'
import { dispatch } from '../../modules/notifications/notification.service.js'
import { todayInOrgTime } from '../payments/invoiceReport.js'

export async function notifyAbsence(
  db: Firestore,
  orgId: string,
  date: string,
  children: Array<{ childId: string; name: string }>
): Promise<void> {
  if (date !== todayInOrgTime()) return
  await Promise.all(
    children.map(async ({ childId, name }) => {
      try {
        const child = (await db.doc(`organizations/${orgId}/children/${childId}`).get()).data()
        // A disconnected child may still name the parent.
        if (!child?.parentUserId || child.assigned === false) return
        await dispatch({
          userId: child.parentUserId as string,
          orgId,
          role: 'parent',
          type: 'child_absent',
          category: 'organizationUpdates',
          title: 'Посещаемость',
          body: `${name}: сегодня отмечено отсутствие`,
          metadata: { childId, orgId },
          priority: 'high',
          channel: 'both',
          dedupKey: `child_absent:${date}:${childId}`,
        })
      } catch (err) {
        console.error('[Attendance] Failed to notify about absence:', err)
      }
    })
  )
}
