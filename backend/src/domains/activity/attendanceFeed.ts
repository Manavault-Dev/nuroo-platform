/**
 * Attendance marks as items of the parent's feed.
 *
 * Nothing is copied: the items are read from the centre's attendance journal on
 * every request, so a corrected or removed mark is corrected for the parent too.
 * Only the day and the status leave the journal — the staff note and the author
 * stay inside the centre.
 */

import type admin from 'firebase-admin'
import { todayInOrgTime } from '../payments/invoiceReport.js'

export const ATTENDANCE_FEED_DAYS = 30

const STATUSES = ['present', 'absent', 'late'] as const
type AttendanceStatus = (typeof STATUSES)[number]

export interface AttendanceFeedItem {
  id: string
  organizationId: string
  childId: string
  type: 'attendance'
  visibility: 'parent_visible'
  authorId: 'system'
  authorRole: 'system'
  authorName: ''
  body: ''
  metadata: { date: string; status: AttendanceStatus }
  relatedEntityId?: undefined
  unreadBy: string[]
  commentCount: 0
  hasParentComment: false
  createdAt: Date
  updatedAt: Date
}

/** `count` days as YYYY-MM-DD, ending with `today`, newest first. */
export function lastDays(today: string, count: number): string[] {
  const end = Date.parse(`${today}T00:00:00Z`)
  return Array.from({ length: count }, (_, i) =>
    new Date(end - i * 86_400_000).toISOString().slice(0, 10)
  )
}

/**
 * Where a mark stands in the feed. A mark made on its own day keeps its real
 * time; one entered later stands at noon of the day it is about (Bishkek is
 * UTC+6 all year), so yesterday's absence never reads as today's.
 */
export function attendanceTime(date: string, markedAt: Date | null): Date {
  if (markedAt && todayInOrgTime(markedAt) === date) return markedAt
  return new Date(`${date}T12:00:00+06:00`)
}

/**
 * The child's marks of the last days, newest first. Nothing for a child who is
 * disconnected from the centre or archived.
 */
export async function listAttendanceFeedItems(
  db: admin.firestore.Firestore,
  orgId: string,
  childId: string,
  now: Date = new Date()
): Promise<AttendanceFeedItem[]> {
  // one mark per child per day lives under `{date}_{childId}`: read by id, no index needed
  const days = lastDays(todayInOrgTime(now), ATTENDANCE_FEED_DAYS)
  const [child, ...snaps] = await db.getAll(
    db.doc(`organizations/${orgId}/children/${childId}`),
    ...days.map((day) => db.doc(`organizations/${orgId}/attendance/${day}_${childId}`))
  )
  if (child.data()?.assigned === false) return []

  return snaps.flatMap((snap, i) => {
    const data = snap.data()
    if (!data || !STATUSES.includes(data.status)) return []
    const date = days[i]
    const at = attendanceTime(date, data.markedAt?.toDate?.() ?? data.markedAt ?? null)
    return [
      {
        id: `attendance_${orgId}_${date}_${childId}`,
        organizationId: orgId,
        childId,
        type: 'attendance' as const,
        visibility: 'parent_visible' as const,
        authorId: 'system' as const,
        authorRole: 'system' as const,
        authorName: '' as const,
        body: '' as const,
        metadata: { date, status: data.status as AttendanceStatus },
        unreadBy: [],
        commentCount: 0 as const,
        hasParentComment: false as const,
        createdAt: at,
        updatedAt: at,
      },
    ]
  })
}
