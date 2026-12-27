/**
 * Reminders to the parent before a confirmed visit: one a day ahead, one an hour ahead.
 *
 * A scheduler runs this every ten minutes. Safe to repeat: before sending, the booking is
 * marked with the time the reminder was for, so a moved visit is reminded about again.
 */
import type { DocumentReference, Firestore } from 'firebase-admin/firestore'
import { eventDispatcher } from '../../modules/notifications/event.dispatcher.js'
import { localDate, localToUtc, orgTimeZone } from '../../shared/time/orgTimeZone.js'
import { bookingDetails } from './booking.notifications.js'
import type { BookingDoc } from './types.js'

const HOUR = 60 * 60 * 1000
const MINUTE = 60 * 1000

// Due from `from` before the start until `until` before it: a late run still sends,
// but never so late that "tomorrow" or "in an hour" would be wrong.
const REMINDERS = [
  { type: 'booking_reminder_24h', mark: 'reminder24hFor', from: 24 * HOUR, until: 22 * HOUR },
  { type: 'booking_reminder_1h', mark: 'reminder1hFor', from: HOUR, until: 20 * MINUTE },
] as const

type Reminder = (typeof REMINDERS)[number]

const visitKey = (booking: BookingDoc) => `${booking.date}T${booking.startTime}`

/** The visit's date and time are read on the centre's own clock. */
export function dueReminder(booking: BookingDoc, now: Date, timeZone: string): Reminder | null {
  if (booking.status !== 'confirmed') return null
  const start = localToUtc(booking.date, booking.startTime, timeZone)
  const left = start - now.getTime()
  const reminder = REMINDERS.find((r) => left <= r.from && left > r.until)
  if (!reminder || booking[reminder.mark] === visitKey(booking)) return null
  // confirmed after the reminder's moment: the parent has only just been told the time
  if (booking.confirmedAt && Date.parse(booking.confirmedAt) > start - reminder.from) return null
  return reminder
}

/** Marks the booking, unless another run got there first or the booking has changed. */
function claim(
  db: Firestore,
  ref: DocumentReference,
  reminder: Reminder,
  now: Date,
  timeZone: string
): Promise<boolean> {
  return db.runTransaction(async (tx) => {
    const booking = (await tx.get(ref)).data() as BookingDoc | undefined
    if (!booking || dueReminder(booking, now, timeZone)?.type !== reminder.type) return false
    tx.update(ref, { [reminder.mark]: visitKey(booking) })
    return true
  })
}

export interface ReminderResult {
  orgs: number
  checked: number
  sent: number
  errors: number
}

/** Every organization; one booking or organization failing never stops the others. */
export async function sendDueBookingReminders(
  db: Firestore,
  opts: { now?: Date; dryRun?: boolean } = {}
): Promise<ReminderResult> {
  const now = opts.now ?? new Date()
  const result: ReminderResult = { orgs: 0, checked: 0, sent: 0, errors: 0 }
  // only these two: organization documents carry pictures and are large
  const orgs = await db.collection('organizations').select('country', 'timeZone').get()

  for (const org of orgs.docs) {
    result.orgs++
    try {
      const timeZone = orgTimeZone(org.data())
      const snap = await db
        .collection(`organizations/${org.id}/bookings`)
        .where('date', '>=', localDate(now.getTime(), timeZone))
        .where('date', '<=', localDate(now.getTime() + 24 * HOUR, timeZone))
        .get()

      for (const doc of snap.docs) {
        result.checked++
        // inside the try from the start: a record with a broken time must cost only itself
        try {
          const booking = doc.data() as BookingDoc
          const reminder = dueReminder(booking, now, timeZone)
          if (!reminder) continue
          if (opts.dryRun) {
            result.sent++
            continue
          }
          // read everything first: once marked, the reminder is not tried again
          const details = await bookingDetails(db, org.id, booking)
          if (!(await claim(db, doc.ref, reminder, now, timeZone))) continue
          await eventDispatcher.deliver({
            type: reminder.type,
            bookingId: doc.id,
            orgId: org.id,
            ...details,
          })
          result.sent++
        } catch (err) {
          console.error('[BookingReminders] Could not send a reminder:', err)
          result.errors++
        }
      }
    } catch (err) {
      console.error('[BookingReminders] Failed for an organization:', err)
      result.errors++
    }
  }
  return result
}
