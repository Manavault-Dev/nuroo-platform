/**
 * Who hears about a booking, end to end through the real routes.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import Fastify from 'fastify'
import type { FastifyInstance } from 'fastify'
import { createMemoryDb } from '../../payments/__tests__/memoryDb.js'

let user = { uid: 'p1', email: 'p1@example.com' }
vi.mock('../../../infrastructure/auth/rbac.js', () => ({
  requireOrgMember: async () => ({ uid: 'owner', role: 'org_admin', branchId: null }),
  memberBranchScope: () => null,
}))
vi.mock('../../../config/index.js', () => ({ config: {} }))
vi.mock('@sentry/node', () => ({ captureMessage: vi.fn(), captureException: vi.fn() }))
vi.mock('firebase-admin', () => ({
  default: { firestore: { FieldValue: { serverTimestamp: () => new Date() } } },
}))
vi.mock('../../../modules/notifications/event.dispatcher.js', () => ({
  eventDispatcher: { dispatch: vi.fn() },
}))
vi.mock('../../../infrastructure/audit/audit.js', () => ({ writeAudit: vi.fn() }))
const removeEvent = vi.hoisted(() => vi.fn())
vi.mock('../../../infrastructure/calendar/calendarSync.service.js', () => ({
  getParentCalendarAuth: async () => ({ connected: false }),
  upsertCalendarEvent: vi.fn(),
  updateCalendarEvent: vi.fn(),
  deleteCalendarEvent: removeEvent,
}))
vi.mock('../../../infrastructure/meetings/google-meet.js', () => ({
  createUniqueLink: async () => ({
    eventId: 'event1',
    meetingUrl: 'https://meet.google.com/abc-defg-hij',
  }),
  createPersistentRoom: vi.fn(),
}))
vi.mock('../../payments/providers/registry.js', () => ({
  getOrgPaymentProvider: async () => null,
}))

const { db, store } = createMemoryDb()
vi.mock('../../../infrastructure/database/firebase.js', () => ({
  getFirestore: () => db,
  getAuth: () => ({ getUser: async (uid: string) => ({ email: `${uid}@example.com` }) }),
}))
import { eventDispatcher } from '../../../modules/notifications/event.dispatcher.js'

type Recipient = { userId: string; email?: string; canDecide: boolean }
type Sent = { type: string; recipients?: Recipient[] } & Record<string, unknown>
const sent = () => vi.mocked(eventDispatcher.dispatch).mock.calls.map(([e]) => e as unknown as Sent)
const ofType = (type: string) => sent().filter((e) => e.type === type)
/** Notifications go out after the answer does. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 20))

const member = (uid: string, role: string, extra: Record<string, unknown> = {}) =>
  store.set(`organizations/o1/members/${uid}`, { role, status: 'active', ...extra })

describe('booking notifications', () => {
  let app: FastifyInstance

  beforeEach(async () => {
    store.clear()
    vi.mocked(eventDispatcher.dispatch).mockClear()
    user = { uid: 'p1', email: 'p1@example.com' }
    store.set('organizations/o1', { name: 'Радуга' })
    store.set('users/p1', { fullName: 'Айгуль', email: 'p1@example.com' })
    store.set('users/s1', { fullName: 'Мээрим' })
    member('owner', 'org_admin')
    member('s1', 'specialist', { branchId: 'north' })
    member('northAdmin', 'org_admin', { branchId: 'north' })
    member('southAdmin', 'org_admin', { branchId: 'south' })
    member('colleague', 'specialist')
    member('gone', 'org_admin', { status: 'removed' })

    app = Fastify({ logger: false })
    app.addHook('onRequest', async (request) => {
      ;(request as unknown as { user: unknown }).user = user
    })
    const { bookingRoute } = await import('../booking.routes.js')
    const { bookingRescheduleRoute } = await import('../booking.reschedule.routes.js')
    await app.register(bookingRoute)
    await app.register(bookingRescheduleRoute)
    await app.ready()
  })
  afterEach(async () => {
    await app.close()
  })

  const slot = { slotId: 'slot1', date: '2099-12-05', startTime: '10:30', endTime: '11:00' }

  const book = async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/marketplace/organizations/o1/bookings',
      payload: { specialistId: 's1', serviceId: null, childId: 'c1', ...slot },
    })
    await settle()
    return res.json().bookingId as string
  }

  const setStatus = async (bookingId: string, payload: Record<string, unknown>) => {
    const res = await app.inject({
      method: 'PUT',
      url: `/orgs/o1/bookings/${bookingId}/status`,
      payload,
    })
    await settle()
    return res
  }

  it('tells the parent the request was sent, not that it is confirmed', async () => {
    const bookingId = await book()

    expect(ofType('booking_confirmed')).toHaveLength(0)
    expect(ofType('booking_requested')).toEqual([
      expect.objectContaining({
        bookingId,
        parentId: 'p1',
        parentEmail: 'p1@example.com',
        specialistName: 'Мээрим',
        orgName: 'Радуга',
        startTime: '10:30',
      }),
    ])
  })

  it('tells the specialist and the admins who can act on it, once each', async () => {
    const bookingId = await book()

    const [event] = ofType('booking_new')
    expect(event).toMatchObject({ bookingId, orgId: 'o1', parentName: 'Айгуль' })
    expect(event.recipients!.map((r) => r.userId).sort()).toEqual(['northAdmin', 'owner', 's1'])
    expect(event.recipients![0].email).toMatch(/@example\.com$/)
  })

  it('asks only those who can confirm to confirm', async () => {
    await book()

    const [event] = ofType('booking_new')
    const can = Object.fromEntries(event.recipients!.map((r) => [r.userId, r.canDecide]))
    expect(can).toEqual({ owner: true, northAdmin: true, s1: false })
  })

  it('tells the parent when the centre confirms', async () => {
    const bookingId = await book()
    vi.mocked(eventDispatcher.dispatch).mockClear()

    const res = await setStatus(bookingId, { status: 'confirmed' })

    expect(res.statusCode).toBe(200)
    expect(sent()).toEqual([
      expect.objectContaining({
        type: 'booking_confirmed',
        bookingId,
        parentId: 'p1',
        parentEmail: 'p1@example.com',
        date: '2099-12-05',
      }),
    ])
  })

  it('sends the Meet link with the confirmation and drops the visit when cancelled', async () => {
    store.set('specialists/s1/integrations/google_calendar', {
      connected: true,
      refreshToken: 'test-token',
    })
    store.set('organizations/o1/specialistServices/online', { name: 'Онлайн', isOnline: true })
    const res = await app.inject({
      method: 'POST',
      url: '/marketplace/organizations/o1/bookings',
      payload: { specialistId: 's1', serviceId: 'online', childId: 'c1', ...slot },
    })
    const bookingId = res.json().bookingId as string
    await settle()

    await setStatus(bookingId, { status: 'confirmed' })

    expect(ofType('booking_confirmed')).toEqual([
      expect.objectContaining({ meetingUrl: 'https://meet.google.com/abc-defg-hij' }),
    ])

    await app.inject({
      method: 'PUT',
      url: `/marketplace/organizations/o1/bookings/${bookingId}/cancel`,
      payload: {},
    })
    await settle()

    expect(removeEvent).toHaveBeenCalledWith('test-token', 'event1')
    expect(store.get(`userBookings/p1/items/${bookingId}`)).toMatchObject({ meetingUrl: null })
  })

  it('tells the parent when the centre cancels, with the reason', async () => {
    const bookingId = await book()
    vi.mocked(eventDispatcher.dispatch).mockClear()

    await setStatus(bookingId, { status: 'cancelled', cancelReason: 'Специалист заболел' })

    expect(sent()).toEqual([
      expect.objectContaining({
        type: 'booking_cancelled',
        parentId: 'p1',
        reason: 'Специалист заболел',
      }),
    ])
  })

  it('says nothing when a visit is only marked as done', async () => {
    const bookingId = await book()
    await setStatus(bookingId, { status: 'confirmed' })
    vi.mocked(eventDispatcher.dispatch).mockClear()

    await setStatus(bookingId, { status: 'completed' })

    expect(sent()).toEqual([])
  })

  it('treats booking the same specialist again as a new booking', async () => {
    const first = await book()
    vi.mocked(eventDispatcher.dispatch).mockClear()

    const res = await app.inject({
      method: 'POST',
      url: `/marketplace/organizations/o1/bookings/${first}/rebook`,
      payload: { ...slot, slotId: 'slot2', date: '2099-12-12' },
    })
    await settle()

    expect(res.statusCode).toBe(201)
    expect(
      sent()
        .map((e) => e.type)
        .sort()
    ).toEqual(['booking_new', 'booking_requested'])
  })
})
