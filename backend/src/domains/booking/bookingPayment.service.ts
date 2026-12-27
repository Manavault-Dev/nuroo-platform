import type { Firestore } from 'firebase-admin/firestore'
import {
  createInvoice,
  cancelInvoice,
  getInvoice,
  updateInvoiceStatus,
} from '../payments/invoice.service.js'
import { getOrgPaymentProvider } from '../payments/providers/registry.js'
import { recordPaymentIncident } from '../payments/paymentIncidents.js'
import { todayInOrgTime } from '../payments/invoiceReport.js'
import { pickStoredProfileName } from '../children/children.service.js'
import { eventDispatcher } from '../../modules/notifications/event.dispatcher.js'
import { writeAudit } from '../../infrastructure/audit/audit.js'
import {
  getParentCalendarAuth,
  deleteCalendarEvent,
} from '../../infrastructure/calendar/calendarSync.service.js'
import { buildStatusUpdate } from './booking.service.js'
import {
  bookingInvoiceDescription,
  bookingNeedsPayment,
  holdDeadline,
  isHoldExpired,
} from './bookingPayment.js'
import { syncSpecialistCalendar } from './booking.calendar.js'
import type { BookingDoc } from './types.js'

export interface BookingPaymentInfo {
  invoiceId: string
  paymentUrl: string
  /** ISO time: the slot is held until then */
  dueAt: string
  amount: number
  currency: 'KGS'
}

const bookingRef = (db: Firestore, orgId: string, id: string) =>
  db.doc(`organizations/${orgId}/bookings/${id}`)
const mirrorRef = (db: Firestore, parentId: string, id: string) =>
  db.doc(`userBookings/${parentId}/items/${id}`)

async function updateBoth(
  db: Firestore,
  orgId: string,
  parentId: string,
  bookingId: string,
  update: Record<string, unknown>
) {
  await bookingRef(db, orgId, bookingId).update(update)
  await mirrorRef(db, parentId, bookingId)
    .update(update)
    .catch(() => {})
}

/**
 * Asks the parent to pay for a booking that has a price. Returns the payment to open, or
 * null when nothing is charged (free, or no Finik at this organization): the booking then
 * works as it always did. If Finik fails, the booking stands and a person is told.
 */
export async function chargeForBooking(
  db: Firestore,
  input: {
    orgId: string
    bookingId: string
    parentId: string
    childId: string | null
    price: unknown
    currency?: string | null
    serviceName?: string | null
    specialistName?: string | null
    date: string
    startTime: string
    now?: Date
  }
): Promise<BookingPaymentInfo | null> {
  const { orgId, bookingId, parentId, now = new Date() } = input
  // only the som is charged through Finik today
  if (input.currency && input.currency !== 'KGS') return null
  const provider = await getOrgPaymentProvider(db, orgId, 'finik')
  if (!bookingNeedsPayment({ price: input.price, providerConnected: !!provider })) return null
  const amount = input.price as number

  const deadline = holdDeadline(now)
  try {
    let childName: string | undefined
    if (input.childId) {
      const link = await db.doc(`organizations/${orgId}/children/${input.childId}`).get()
      const own = link.exists ? null : await db.doc(`children/${input.childId}`).get()
      childName = pickStoredProfileName((link.exists ? link : own)?.data()) ?? undefined
    }
    if (!childName) {
      // a booking with no child of its own: the invoice is for the parent
      const parent = (await db.doc(`users/${parentId}`).get()).data()
      childName = (parent?.fullName || parent?.name || parent?.displayName || undefined) as
        | string
        | undefined
    }
    const invoice = await createInvoice(
      db,
      orgId,
      {
        parentId,
        childId: input.childId,
        childName,
        amount,
        currency: 'KGS',
        description: bookingInvoiceDescription(input),
        dueDate: todayInOrgTime(deadline),
        sourceType: 'booking',
        sourceId: bookingId,
        checkout: true,
      },
      parentId
    )
    if (!invoice.paymentUrl) throw new Error('The provider gave no payment link')

    await updateBoth(db, orgId, parentId, bookingId, {
      invoiceId: invoice.invoiceId,
      paymentStatus: 'pending',
      paymentDueAt: deadline.toISOString(),
      price: amount,
    })
    return {
      invoiceId: invoice.invoiceId,
      paymentUrl: invoice.paymentUrl,
      dueAt: deadline.toISOString(),
      amount,
      currency: 'KGS',
    }
  } catch (err) {
    console.error('[BookingPayment] Could not create the invoice:', err)
    await recordPaymentIncident(db, {
      kind: 'booking_invoice_failed',
      provider: 'finik',
      transactionId: '',
      invoiceId: '',
      orgId,
      status: `booking:${bookingId}`,
    })
    return null
  }
}

/**
 * The booking is canceled before it was paid: its invoice goes with it, so the parent is
 * not left with a link to pay for something that no longer exists.
 */
export async function cancelBookingInvoice(
  db: Firestore,
  orgId: string,
  bookingId: string,
  booking: Pick<BookingDoc, 'parentId' | 'invoiceId' | 'paymentStatus'>
): Promise<void> {
  if (!booking.invoiceId || booking.paymentStatus !== 'pending') return
  try {
    await cancelInvoice(db, orgId, booking.invoiceId, 'system')
  } catch (err) {
    // already paid or already closed: nothing to cancel
    console.error('[BookingPayment] Invoice not canceled:', err)
    return
  }
  await updateBoth(db, orgId, booking.parentId, bookingId, { paymentStatus: 'released' }).catch(
    () => {}
  )
}

export interface HoldReleaseResult {
  checked: number
  released: number
  /** unpaid by our records but Finik says paid: recorded instead of released */
  recoveredPayments: number
  /** left alone because something could not be checked */
  skipped: number
}

/**
 * Lets go of bookings whose day for paying ran out. Before a booking is released, the
 * payment is looked up at Finik: a parent who paid, whose confirmation we missed, keeps
 * the booking. If Finik cannot be asked, the booking stays: never cancel on a guess.
 */
export async function releaseExpiredHolds(
  db: Firestore,
  orgId: string,
  opts: { now?: Date; dryRun?: boolean } = {}
): Promise<HoldReleaseResult> {
  const { now = new Date(), dryRun = false } = opts
  const result: HoldReleaseResult = { checked: 0, released: 0, recoveredPayments: 0, skipped: 0 }

  const snap = await db
    .collection(`organizations/${orgId}/bookings`)
    .where('paymentDueAt', '<=', now.toISOString())
    .get()
  const expired = snap.docs.filter((d) => isHoldExpired(d.data() as BookingDoc, now))
  if (expired.length === 0) return result

  const provider = await getOrgPaymentProvider(db, orgId, 'finik')

  for (const doc of expired) {
    result.checked++
    const booking = doc.data() as BookingDoc
    const bookingId = doc.id
    try {
      const invoice = booking.invoiceId ? await getInvoice(db, orgId, booking.invoiceId) : null

      if (invoice?.status === 'paid') {
        if (!dryRun)
          await updateBoth(db, orgId, booking.parentId, bookingId, {
            paymentStatus: 'paid',
            paidAt: invoice.paidAt?.toISOString() ?? now.toISOString(),
          })
        result.recoveredPayments++
        continue
      }
      if (invoice?.providerPaymentId) {
        if (!provider) {
          result.skipped++
          continue
        }
        const atProvider = await provider.getPaymentStatus(invoice.providerPaymentId)
        if (atProvider === 'paid') {
          if (!dryRun) {
            await updateInvoiceStatus(
              db,
              orgId,
              invoice.invoiceId,
              'paid',
              undefined,
              undefined,
              'reconciliation'
            )
          }
          result.recoveredPayments++
          continue
        }
      }

      if (dryRun) {
        result.released++
        continue
      }

      const reason = 'Payment was not received within 24 hours'
      const update = { ...buildStatusUpdate('cancelled', reason), paymentStatus: 'released' }
      await db.runTransaction(async (tx) => {
        tx.update(doc.ref, update)
        tx.update(mirrorRef(db, booking.parentId, bookingId), update)
        if (booking.slotId) {
          tx.update(db.doc(`organizations/${orgId}/slots/${booking.slotId}`), {
            status: 'available',
            bookingId: null,
          })
        }
      })
      if (invoice) {
        await cancelInvoice(db, orgId, invoice.invoiceId, 'system').catch((err) =>
          console.error('[BookingPayment] Invoice not canceled:', err)
        )
      }
      result.released++
      void notifyReleased(db, orgId, bookingId, booking, reason)
    } catch (err) {
      console.error('[BookingPayment] Could not release a held booking:', err)
      result.skipped++
    }
  }
  return result
}

/** Tells the parent, records it, and clears their calendar. None of it can undo the release. */
async function notifyReleased(
  db: Firestore,
  orgId: string,
  bookingId: string,
  booking: BookingDoc,
  reason: string
): Promise<void> {
  writeAudit({
    db,
    orgId,
    entityType: 'booking',
    entityId: bookingId,
    action: 'booking.cancelled',
    actorId: 'system',
    actorRole: 'system',
    before: { status: booking.status },
    after: { status: 'cancelled' },
    reason,
  })
  try {
    const [parentSnap, specialistSnap] = await Promise.all([
      db.doc(`users/${booking.parentId}`).get(),
      db.doc(`users/${booking.specialistId}`).get(),
    ])
    const parent = parentSnap.data() as
      | { email?: string; fullName?: string; phoneNumber?: string }
      | undefined
    eventDispatcher.dispatch({
      type: 'booking_cancelled',
      bookingId,
      orgId,
      parentId: booking.parentId,
      parentName: parent?.fullName ?? 'Родитель',
      parentEmail: parent?.email || undefined,
      parentPhone: parent?.phoneNumber ?? null,
      specialistName:
        (specialistSnap.data() as { fullName?: string } | undefined)?.fullName ?? 'Специалист',
      date: booking.date,
      startTime: booking.startTime,
      reason,
    })
  } catch (err) {
    console.error('[BookingPayment] Notification failed:', err)
  }
  if (booking.googleCalendarEventId) {
    try {
      const auth = await getParentCalendarAuth(booking.parentId)
      if (auth.connected && auth.refreshToken) {
        await deleteCalendarEvent(auth.refreshToken, booking.googleCalendarEventId)
      }
    } catch (err) {
      console.error('[BookingPayment] Calendar event delete failed:', err)
    }
  }
  // and the specialist's: a confirmed visit can be released too
  await syncSpecialistCalendar(db, orgId, bookingId)
}

/** Every organization, one failing never stops the others. */
export async function releaseAllExpiredHolds(
  db: Firestore,
  opts: { now?: Date; dryRun?: boolean } = {}
): Promise<HoldReleaseResult & { orgs: number; errors: number }> {
  const total = { checked: 0, released: 0, recoveredPayments: 0, skipped: 0, orgs: 0, errors: 0 }
  const orgs = await db.collection('organizations').select().get()
  for (const org of orgs.docs) {
    total.orgs++
    try {
      const r = await releaseExpiredHolds(db, org.id, opts)
      total.checked += r.checked
      total.released += r.released
      total.recoveredPayments += r.recoveredPayments
      total.skipped += r.skipped
    } catch (err) {
      console.error('[BookingPayment] Hold release failed for an organization:', err)
      total.errors++
    }
  }
  return total
}
