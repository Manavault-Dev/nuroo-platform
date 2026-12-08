import { FieldValue, type Firestore } from 'firebase-admin/firestore'

import { dayOf } from './days.js'

/**
 * One document per account per day (`{day}_{uid}`): `opened` when the app or the web asked
 * for the profile at start-up, `useful` with the `kinds` of useful actions done that day (see
 * usefulActions.ts). It is the history behind active users and retention; Firebase Auth only
 * keeps the last sign-in.
 *
 * Server-only (see firestore.rules). Repeats within a day are skipped in memory, and writes
 * merge, so several server instances writing the same day are harmless.
 */
export const ACTIVITY_COLLECTION = 'userActivityDays'

const MAX_REMEMBERED = 50_000
const recorded = new Set<string>() // `${day}|${uid}|${what}`

/** Test hook. */
export function forgetRecordedActivity(): void {
  recorded.clear()
}

/** Never throws and never waits: a missed mark must not slow down or break a request. */
function mark(db: Firestore, uid: string, now: Date, what: string, data: Record<string, unknown>) {
  const day = dayOf(now)
  const key = `${day}|${uid}|${what}`
  if (recorded.has(key)) return
  if (recorded.size >= MAX_REMEMBERED) recorded.clear()
  recorded.add(key)
  try {
    db.doc(`${ACTIVITY_COLLECTION}/${day}_${uid}`)
      .set({ uid, day, at: FieldValue.serverTimestamp(), ...data }, { merge: true })
      .catch(() => recorded.delete(key))
  } catch {
    recorded.delete(key)
  }
}

/** The account opened Nuroo today. */
export function recordDailyActive(db: Firestore, uid: string, now = new Date()): void {
  mark(db, uid, now, 'opened', { opened: true })
}

/** The account did something useful today. */
export function recordUsefulAction(
  db: Firestore,
  uid: string,
  kind: string,
  now = new Date()
): void {
  mark(db, uid, now, kind, { useful: true, kinds: FieldValue.arrayUnion(kind) })
}
