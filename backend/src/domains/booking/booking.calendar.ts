/**
 * The specialist's Google Calendar follows their bookings: a confirmed visit appears there,
 * moves with it and leaves with it. An online service gets a Google Meet link of its own.
 *
 * It reads the booking as it is now and makes the calendar match, so it can be called after
 * any change. Nothing happens for a specialist without a connected calendar. It never throws.
 */
import type { DocumentReference, Firestore } from 'firebase-admin/firestore'
import {
  deleteCalendarEvent,
  updateCalendarEvent,
  upsertCalendarEvent,
} from '../../infrastructure/calendar/calendarSync.service.js'
import { createUniqueLink } from '../../infrastructure/meetings/google-meet.js'
import { orgTimeZone } from '../../shared/time/orgTimeZone.js'
import { getSpecialistRefreshToken } from '../cohorts/cohorts.helpers.js'
import { bookingDetails } from './booking.notifications.js'
import type { BookingDoc } from './types.js'

// the parent's confirmation waits for the link, but not for a Google that does not answer
const WAIT_MS = 10_000

type CalendarFields = Pick<BookingDoc, 'specialistEventId' | 'meetingUrl'>

/** Answers with the booking's Meet link, or null when there is none. */
export async function syncSpecialistCalendar(
  db: Firestore,
  orgId: string,
  bookingId: string
): Promise<string | null> {
  let timer: NodeJS.Timeout | undefined
  const gaveUp = new Promise<null>((resolve) => {
    timer = setTimeout(resolve, WAIT_MS, null)
  })
  const link = await Promise.race([sync(db, orgId, bookingId), gaveUp])
  clearTimeout(timer)
  return link
}

async function sync(db: Firestore, orgId: string, bookingId: string): Promise<string | null> {
  let specialistId: string | undefined
  try {
    const ref = db.doc(`organizations/${orgId}/bookings/${bookingId}`)
    const booking = (await ref.get()).data() as BookingDoc | undefined
    if (!booking) return null
    specialistId = booking.specialistId

    const eventId = booking.specialistEventId
    const link = booking.meetingUrl ?? null
    const off = booking.status === 'cancelled' || booking.status === 'no_show'
    if (off ? !eventId : booking.status !== 'confirmed') return link

    const refreshToken = await getSpecialistRefreshToken(db, booking.specialistId)
    if (!refreshToken) return link

    if (off) {
      await deleteCalendarEvent(refreshToken, eventId!)
      await save(db, ref, booking, { specialistEventId: null, meetingUrl: null })
      return null
    }

    const timeZone = orgTimeZone((await db.doc(`organizations/${orgId}`).get()).data())
    const times = {
      timeZone,
      startDateTime: `${booking.date}T${booking.startTime}:00`,
      endDateTime: `${booking.date}T${booking.endTime}:00`,
    }
    if (eventId) {
      await updateCalendarEvent(refreshToken, eventId, times)
      return link
    }

    const [details, serviceSnap] = await Promise.all([
      bookingDetails(db, orgId, booking),
      booking.serviceId
        ? db.doc(`organizations/${orgId}/specialistServices/${booking.serviceId}`).get()
        : null,
    ])
    // the parent's notes stay out: they can be about the child's health
    const title = `${details.serviceName ?? 'Запись'} · ${details.parentName}`
    const description = `${details.orgName} · Nuroo`
    const created =
      serviceSnap?.data()?.isOnline === true
        ? await createUniqueLink({
            title,
            description,
            date: booking.date,
            startTime: booking.startTime,
            endTime: booking.endTime,
            timeZone,
            refreshToken,
          })
        : {
            eventId: await upsertCalendarEvent(refreshToken, { title, description, ...times }),
            meetingUrl: null,
          }

    // the booking may have been cancelled or moved while Google was answering
    const kept = await db.runTransaction(async (tx) => {
      const latest = (await tx.get(ref)).data() as BookingDoc | undefined
      const unchanged =
        latest?.status === 'confirmed' &&
        !latest.specialistEventId &&
        latest.date === booking.date &&
        latest.startTime === booking.startTime
      if (unchanged) {
        tx.update(ref, { specialistEventId: created.eventId, meetingUrl: created.meetingUrl })
      }
      return unchanged
    })
    if (!kept) {
      await deleteCalendarEvent(refreshToken, created.eventId)
      return null
    }
    await mirror(db, booking, bookingId, { meetingUrl: created.meetingUrl })
    return created.meetingUrl
  } catch (err) {
    console.error('[Booking] Specialist calendar sync failed:', err)
    // access was withdrawn or ran out: show the calendar as disconnected, so it gets reconnected
    if (specialistId && err instanceof Error && err.message.includes('invalid_grant')) {
      await db
        .doc(`specialists/${specialistId}/integrations/google_calendar`)
        .update({ connected: false, refreshToken: null, updatedAt: new Date().toISOString() })
        .catch(() => {})
    }
    return null
  }
}

async function save(
  db: Firestore,
  ref: DocumentReference,
  booking: BookingDoc,
  fields: CalendarFields
): Promise<void> {
  await ref.update(fields)
  await mirror(db, booking, ref.id, { meetingUrl: fields.meetingUrl })
}

/** The parent's copy of the booking carries the link; the event id is the specialist's. */
async function mirror(
  db: Firestore,
  booking: BookingDoc,
  bookingId: string,
  fields: CalendarFields
): Promise<void> {
  await db
    .doc(`userBookings/${booking.parentId}/items/${bookingId}`)
    .update(fields)
    .catch(() => {})
}
