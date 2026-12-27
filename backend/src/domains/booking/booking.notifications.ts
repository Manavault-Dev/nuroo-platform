/**
 * Who hears about a booking, and when.
 *
 * A new booking is only a request until the centre confirms it: the parent is told it was
 * sent, and the people who can act on it are told it arrived. The parent hears again when
 * the centre confirms or cancels.
 *
 * Call these without awaiting: they run after the answer is decided and never throw.
 */
import type { Firestore } from 'firebase-admin/firestore'
import { getAuth } from '../../infrastructure/database/firebase.js'
import { eventDispatcher } from '../../modules/notifications/event.dispatcher.js'
import { adminIds, staffToNotify } from '../orgPosts/orgPosts.replies.js'
import type { BookingDoc } from './types.js'

interface Account {
  name: string | null
  email: string | undefined
  phone: string | null
}

async function accountOf(db: Firestore, uid: string): Promise<Account> {
  const [userSnap, specialistSnap] = await Promise.all([
    db.doc(`users/${uid}`).get(),
    db.doc(`specialists/${uid}`).get(),
  ])
  const user = userSnap.data() as
    | { email?: string; fullName?: string; phoneNumber?: string }
    | undefined
  const specialist = specialistSnap.data() as { email?: string; fullName?: string } | undefined
  let email = user?.email || specialist?.email
  if (!email) {
    email = await getAuth()
      .getUser(uid)
      .then((record) => record.email)
      .catch(() => undefined)
  }
  return {
    name: user?.fullName || specialist?.fullName || null,
    email,
    phone: user?.phoneNumber ?? null,
  }
}

/** What every message about one booking says. */
export async function bookingDetails(db: Firestore, orgId: string, booking: BookingDoc) {
  const [parent, specialist, orgSnap, serviceSnap] = await Promise.all([
    accountOf(db, booking.parentId),
    accountOf(db, booking.specialistId),
    db.doc(`organizations/${orgId}`).get(),
    booking.serviceId
      ? db.doc(`organizations/${orgId}/specialistServices/${booking.serviceId}`).get()
      : null,
  ])
  return {
    parentId: booking.parentId,
    parentName: parent.name ?? 'Родитель',
    parentEmail: parent.email,
    parentPhone: parent.phone,
    specialistName: specialist.name ?? 'Специалист',
    orgName: (orgSnap.data() as { name?: string } | undefined)?.name ?? orgId,
    serviceName: (serviceSnap?.data() as { name?: string } | undefined)?.name ?? null,
    date: booking.date,
    startTime: booking.startTime,
    endTime: booking.endTime,
    meetingUrl: booking.meetingUrl ?? null,
  }
}

export async function notifyBookingCreated(
  db: Firestore,
  orgId: string,
  bookingId: string,
  booking: BookingDoc
): Promise<void> {
  try {
    const details = await bookingDetails(db, orgId, booking)
    eventDispatcher.dispatch({ type: 'booking_requested', bookingId, orgId, ...details })

    const branchId = booking.branchId ?? null
    const staff = await staffToNotify(db, orgId, booking.specialistId, branchId)
    const admins = new Set(await adminIds(db, orgId, branchId))
    const recipients = await Promise.all(
      staff.map(async (userId) => ({
        userId,
        email: (await accountOf(db, userId)).email,
        canDecide: admins.has(userId),
      }))
    )
    eventDispatcher.dispatch({
      type: 'booking_new',
      bookingId,
      orgId,
      recipients,
      parentName: details.parentName,
      serviceName: details.serviceName,
      date: details.date,
      startTime: details.startTime,
      endTime: details.endTime,
    })
  } catch (err) {
    console.error('[Booking] New booking notification failed:', err)
  }
}

export async function notifyBookingDecided(
  db: Firestore,
  orgId: string,
  bookingId: string,
  booking: BookingDoc,
  status: 'confirmed' | 'cancelled',
  reason?: string | null
): Promise<void> {
  try {
    const details = await bookingDetails(db, orgId, booking)
    eventDispatcher.dispatch(
      status === 'confirmed'
        ? { type: 'booking_confirmed', bookingId, orgId, ...details }
        : { type: 'booking_cancelled', bookingId, orgId, ...details, reason: reason ?? null }
    )
  } catch (err) {
    console.error('[Booking] Decision notification failed:', err)
  }
}
