/**
 * Paying for a booking, as it runs: the real service over an in-memory Firestore, with a
 * stand-in for Finik whose answers each test chooses.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { createMemoryDb } from '../../payments/__tests__/memoryDb.js'

vi.mock('../../../config/index.js', () => ({ config: {} }))
vi.mock('@sentry/node', () => ({ captureMessage: vi.fn(), captureException: vi.fn() }))
vi.mock('firebase-admin', () => ({
  default: { firestore: { FieldValue: { serverTimestamp: () => new Date() } } },
}))
const dispatch = vi.hoisted(() => vi.fn())
vi.mock('../../../modules/notifications/event.dispatcher.js', () => ({
  eventDispatcher: { dispatch },
}))
vi.mock('../../../infrastructure/audit/audit.js', () => ({ writeAudit: vi.fn() }))
vi.mock('../../../infrastructure/calendar/calendarSync.service.js', () => ({
  getParentCalendarAuth: async () => ({ connected: false }),
  deleteCalendarEvent: vi.fn(),
}))
vi.mock('../../payments/providers/registry.js', () => ({ getOrgPaymentProvider: vi.fn() }))
const syncCalendar = vi.hoisted(() => vi.fn())
vi.mock('../booking.calendar.js', () => ({ syncSpecialistCalendar: syncCalendar }))

const { db, store, ts } = createMemoryDb()
import { getOrgPaymentProvider } from '../../payments/providers/registry.js'
import {
  cancelBookingInvoice,
  chargeForBooking,
  releaseAllExpiredHolds,
  releaseExpiredHolds,
} from '../bookingPayment.service.js'
import { updateInvoiceStatus } from '../../payments/invoice.service.js'

const NOW = new Date('2026-12-01T10:00:00Z')
const PAST = '2026-12-01T09:00:00.000Z' // the hold ran out an hour ago
const FUTURE = '2026-12-01T20:00:00.000Z'

function finik(opts: { status?: string; failCreate?: boolean; failStatus?: boolean } = {}) {
  const provider = {
    name: 'finik',
    createInvoice: vi.fn(async () => {
      if (opts.failCreate) throw new Error('Finik is down')
      return { providerPaymentId: 'fin-1', paymentUrl: 'https://pay/fin-1', status: 'pending' }
    }),
    cancelInvoice: vi.fn(async () => {}),
    getPaymentStatus: vi.fn(async () => {
      if (opts.failStatus) throw new Error('timeout')
      return opts.status ?? 'pending'
    }),
  }
  vi.mocked(getOrgPaymentProvider).mockResolvedValue(provider as never)
  return provider
}

const charge = (over: Record<string, unknown> = {}) =>
  chargeForBooking(db, {
    orgId: 'o1',
    bookingId: 'b1',
    parentId: 'p1',
    childId: 'c1',
    price: 1500,
    currency: 'KGS',
    serviceName: 'Логопед',
    date: '2026-12-05',
    startTime: '10:30',
    now: NOW,
    ...over,
  })

function seedBooking(over: Record<string, unknown> = {}, id = 'b1') {
  const doc = {
    orgId: 'o1',
    specialistId: 's1',
    parentId: 'p1',
    childId: 'c1',
    slotId: 'slot1',
    date: '2026-12-05',
    startTime: '10:30',
    endTime: '11:00',
    status: 'pending',
    ...over,
  }
  store.set(`organizations/o1/bookings/${id}`, doc)
  store.set(`userBookings/p1/items/${id}`, { ...doc })
  return doc
}
const booking = (id = 'b1') =>
  store.get(`organizations/o1/bookings/${id}`) as Record<string, unknown>
const mirror = (id = 'b1') => store.get(`userBookings/p1/items/${id}`) as Record<string, unknown>
const invoices = () =>
  [...store.entries()].filter(([p]) => /^organizations\/o1\/invoices\/[^/]+$/.test(p))
const incidents = () => [...store.entries()].filter(([p]) => p.startsWith('paymentIncidents/'))

/** a booking that is waiting for its money, as chargeForBooking leaves it */
function heldBooking(dueAt: string, over: Record<string, unknown> = {}, id = 'b1') {
  seedBooking(
    { invoiceId: `inv-${id}`, paymentStatus: 'pending', paymentDueAt: dueAt, price: 1500, ...over },
    id
  )
  store.set(`organizations/o1/invoices/inv-${id}`, {
    orgId: 'o1',
    parentId: 'p1',
    childId: 'c1',
    amount: 1500,
    currency: 'KGS',
    description: 'Логопед',
    dueDate: '2026-12-02',
    status: 'pending',
    providerPaymentId: `fin-${id}`,
    paymentUrl: 'https://pay/x',
    sourceType: 'booking',
    sourceId: id,
    createdBy: 'p1',
    createdAt: ts('2026-12-01T00:00:00Z'),
    updatedAt: ts('2026-12-01T00:00:00Z'),
  })
  store.set('organizations/o1/slots/slot1', { status: 'booked', bookingId: id })
}

beforeEach(() => {
  store.clear()
  dispatch.mockReset()
  vi.mocked(getOrgPaymentProvider).mockReset()
})

describe('asking the parent to pay', () => {
  beforeEach(() => seedBooking())

  it('makes an invoice for the booking and holds the slot for a day', async () => {
    finik()
    const payment = await charge()

    expect(payment).toMatchObject({
      paymentUrl: 'https://pay/fin-1',
      dueAt: '2026-12-02T10:00:00.000Z',
      amount: 1500,
      currency: 'KGS',
    })
    const [[, invoice]] = invoices()
    expect(invoice).toMatchObject({
      sourceType: 'booking',
      sourceId: 'b1',
      parentId: 'p1',
      amount: 1500,
      dueDate: '2026-12-02',
      description: 'Логопед · 05.12.2026 10:30',
      status: 'pending',
    })
    for (const doc of [booking(), mirror()]) {
      expect(doc).toMatchObject({
        paymentStatus: 'pending',
        paymentDueAt: '2026-12-02T10:00:00.000Z',
        price: 1500,
        invoiceId: payment!.invoiceId,
      })
    }
  })

  it('charges nothing for a free booking, another currency, or an organization without Finik', async () => {
    finik()
    expect(await charge({ price: 0 })).toBeNull()
    expect(await charge({ price: undefined })).toBeNull()
    expect(await charge({ currency: 'USD' })).toBeNull()
    vi.mocked(getOrgPaymentProvider).mockResolvedValue(null as never)
    expect(await charge()).toBeNull()

    expect(invoices()).toHaveLength(0)
    expect(booking().paymentStatus).toBeUndefined()
    expect(incidents()).toHaveLength(0)
  })

  it('keeps the booking and tells a person when the invoice could not be made', async () => {
    finik({ failCreate: true })
    const payment = await charge()

    expect(payment).toBeNull()
    expect(booking().status).toBe('pending')
    expect(booking().paymentStatus).toBeUndefined()
    expect(incidents()[0][1]).toMatchObject({
      kind: 'booking_invoice_failed',
      orgId: 'o1',
      status: 'booking:b1',
      resolved: false,
    })
  })

  it('names the invoice after the child, or after the parent when there is no child record', async () => {
    finik()
    seedBooking()
    store.set('organizations/o1/children/c1', { name: 'Айдана Бекова' })
    await charge()
    expect(invoices()[0][1].childName).toBe('Айдана Бекова')

    store.clear()
    seedBooking()
    store.set('users/p1', { fullName: 'Мээрим Бекова' })
    await charge({ childId: 'p1' })
    expect(invoices()[0][1].childName).toBe('Мээрим Бекова')
  })

  it('works for a booking made for no child in particular', async () => {
    finik()
    const payment = await charge({ childId: null })

    expect(payment).not.toBeNull()
    expect(invoices()[0][1]).toMatchObject({ childId: '' })
  })
})

describe('when the parent pays', () => {
  it('marks the booking paid, here and in the parent’s list', async () => {
    finik()
    seedBooking()
    const payment = await charge()

    await updateInvoiceStatus(
      db,
      'o1',
      payment!.invoiceId,
      'paid',
      new Date('2026-12-01T11:00:00Z'),
      'txn1'
    )

    for (const doc of [booking(), mirror()]) {
      expect(doc).toMatchObject({ paymentStatus: 'paid', paidAt: '2026-12-01T11:00:00.000Z' })
    }
  })

  it('a second "paid" changes nothing', async () => {
    finik()
    seedBooking()
    const payment = await charge()
    await updateInvoiceStatus(
      db,
      'o1',
      payment!.invoiceId,
      'paid',
      new Date('2026-12-01T11:00:00Z')
    )
    await updateInvoiceStatus(
      db,
      'o1',
      payment!.invoiceId,
      'paid',
      new Date('2026-12-01T15:00:00Z')
    )

    expect(booking().paidAt).toBe('2026-12-01T11:00:00.000Z')
  })

  it('money arriving after the booking was released is raised for a person, not lost', async () => {
    heldBooking(PAST)
    finik({ status: 'pending' })
    await releaseExpiredHolds(db, 'o1', { now: NOW })
    expect(booking().paymentStatus).toBe('released')

    await updateInvoiceStatus(
      db,
      'o1',
      'inv-b1',
      'paid',
      new Date('2026-12-01T12:00:00Z'),
      'txn-late'
    )

    expect(booking().status).toBe('cancelled')
    expect(incidents()[0][1]).toMatchObject({
      kind: 'booking_paid_after_release',
      invoiceId: 'inv-b1',
      transactionId: 'txn-late',
      orgId: 'o1',
    })
  })
})

describe('canceling before paying', () => {
  it('takes the invoice with it, so there is nothing left to pay', async () => {
    const provider = finik()
    heldBooking(FUTURE)

    await cancelBookingInvoice(db, 'o1', 'b1', booking() as never)

    expect(store.get('organizations/o1/invoices/inv-b1')?.status).toBe('canceled')
    expect(provider.cancelInvoice).toHaveBeenCalledWith('fin-b1')
    expect(booking().paymentStatus).toBe('released')
    expect(mirror().paymentStatus).toBe('released')
  })

  it('leaves a booking that was never charged, or already paid, alone', async () => {
    finik()
    seedBooking()
    await cancelBookingInvoice(db, 'o1', 'b1', booking() as never)
    expect(booking().paymentStatus).toBeUndefined()

    heldBooking(FUTURE, { paymentStatus: 'paid' })
    await cancelBookingInvoice(db, 'o1', 'b1', booking() as never)
    expect(store.get('organizations/o1/invoices/inv-b1')?.status).toBe('pending')
  })
})

describe('letting go of a booking nobody paid for', () => {
  it('cancels it, frees the slot, closes the invoice and tells the parent', async () => {
    const provider = finik({ status: 'pending' })
    heldBooking(PAST)

    const result = await releaseExpiredHolds(db, 'o1', { now: NOW })

    expect(result).toMatchObject({ checked: 1, released: 1, recoveredPayments: 0, skipped: 0 })
    for (const doc of [booking(), mirror()]) {
      expect(doc).toMatchObject({ status: 'cancelled', paymentStatus: 'released' })
    }
    expect(store.get('organizations/o1/slots/slot1')).toMatchObject({
      status: 'available',
      bookingId: null,
    })
    expect(store.get('organizations/o1/invoices/inv-b1')?.status).toBe('canceled')
    expect(provider.cancelInvoice).toHaveBeenCalled()
    await vi.waitFor(() =>
      expect(dispatch).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'booking_cancelled', bookingId: 'b1', parentId: 'p1' })
      )
    )
  })

  it('also releases a booking the specialist had confirmed', async () => {
    finik()
    heldBooking(PAST, { status: 'confirmed' })
    await releaseExpiredHolds(db, 'o1', { now: NOW })
    expect(booking().status).toBe('cancelled')
    await vi.waitFor(() => expect(syncCalendar).toHaveBeenCalledWith(db, 'o1', 'b1'))
  })

  it('leaves alone a booking still inside its day', async () => {
    finik()
    heldBooking(FUTURE)
    const result = await releaseExpiredHolds(db, 'o1', { now: NOW })

    expect(result.checked).toBe(0)
    expect(booking().status).toBe('pending')
    expect(store.get('organizations/o1/slots/slot1')?.status).toBe('booked')
  })

  it('leaves alone bookings that are not waiting for money', async () => {
    finik()
    heldBooking(PAST, { paymentStatus: 'paid' }, 'paid')
    heldBooking(PAST, { status: 'completed' }, 'done')
    seedBooking({}, 'free')

    const result = await releaseExpiredHolds(db, 'o1', { now: NOW })

    expect(result.checked).toBe(0)
    expect(booking('paid').status).toBe('pending')
    expect(booking('done').status).toBe('completed')
  })

  it('keeps the booking of a parent who paid but whose confirmation we missed', async () => {
    finik({ status: 'paid' })
    heldBooking(PAST)

    const result = await releaseExpiredHolds(db, 'o1', { now: NOW })

    expect(result).toMatchObject({ released: 0, recoveredPayments: 1 })
    expect(booking()).toMatchObject({ status: 'pending', paymentStatus: 'paid' })
    expect(store.get('organizations/o1/invoices/inv-b1')?.status).toBe('paid')
    expect(store.get('organizations/o1/slots/slot1')?.status).toBe('booked')
  })

  it('keeps a booking whose invoice we already know is paid', async () => {
    finik({ status: 'pending' })
    heldBooking(PAST)
    store.set('organizations/o1/invoices/inv-b1', {
      ...(store.get('organizations/o1/invoices/inv-b1') as object),
      status: 'paid',
      paidAt: ts('2026-12-01T08:00:00Z'),
    })

    await releaseExpiredHolds(db, 'o1', { now: NOW })

    expect(booking()).toMatchObject({ status: 'pending', paymentStatus: 'paid' })
  })

  it('never cancels on a guess: if Finik cannot be asked, the booking stays', async () => {
    finik({ failStatus: true })
    heldBooking(PAST)

    const result = await releaseExpiredHolds(db, 'o1', { now: NOW })

    expect(result).toMatchObject({ released: 0, skipped: 1 })
    expect(booking()).toMatchObject({ status: 'pending', paymentStatus: 'pending' })
    expect(store.get('organizations/o1/slots/slot1')?.status).toBe('booked')
  })

  it('a dry run counts and changes nothing', async () => {
    finik({ status: 'pending' })
    heldBooking(PAST)

    const result = await releaseExpiredHolds(db, 'o1', { now: NOW, dryRun: true })

    expect(result.released).toBe(1)
    expect(booking()).toMatchObject({ status: 'pending', paymentStatus: 'pending' })
    expect(store.get('organizations/o1/slots/slot1')?.status).toBe('booked')
    expect(dispatch).not.toHaveBeenCalled()
  })

  it('is safe to run twice', async () => {
    finik({ status: 'pending' })
    heldBooking(PAST)
    await releaseExpiredHolds(db, 'o1', { now: NOW })
    const again = await releaseExpiredHolds(db, 'o1', { now: NOW })

    expect(again.checked).toBe(0)
  })

  it('goes through every organization, and one failing does not stop the rest', async () => {
    finik({ status: 'pending' })
    store.set('organizations/o1', { name: 'A' })
    store.set('organizations/o2', { name: 'B' })
    heldBooking(PAST)

    const total = await releaseAllExpiredHolds(db, { now: NOW })

    expect(total).toMatchObject({ orgs: 2, released: 1, errors: 0 })
  })
})
