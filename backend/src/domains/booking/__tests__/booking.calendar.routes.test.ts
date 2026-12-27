/**
 * The visit lands in the parent's calendar at the centre's local time, wherever that is.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import Fastify from 'fastify'
import type { FastifyInstance } from 'fastify'
import { createMemoryDb } from '../../payments/__tests__/memoryDb.js'

const calendar = vi.hoisted(() => ({ upsert: vi.fn(), update: vi.fn() }))
vi.mock('../../../infrastructure/calendar/calendarSync.service.js', () => ({
  getParentCalendarAuth: async () => ({ connected: true, refreshToken: 'test-token' }),
  upsertCalendarEvent: calendar.upsert,
  updateCalendarEvent: calendar.update,
  deleteCalendarEvent: vi.fn(),
}))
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
vi.mock('../../payments/providers/registry.js', () => ({
  getOrgPaymentProvider: async () => null,
}))

const { db, store } = createMemoryDb()
vi.mock('../../../infrastructure/database/firebase.js', () => ({
  getFirestore: () => db,
  getAuth: () => ({ getUser: async () => ({ email: undefined }) }),
}))

const settle = () => new Promise((resolve) => setTimeout(resolve, 20))
const slot = { slotId: 'slot1', date: '2099-12-05', startTime: '10:30', endTime: '11:00' }
const inTashkent = expect.objectContaining({ timeZone: 'Asia/Tashkent' })

describe('calendar events of a centre in Tashkent', () => {
  let app: FastifyInstance

  beforeEach(async () => {
    store.clear()
    calendar.upsert.mockReset().mockResolvedValue('event1')
    calendar.update.mockReset().mockResolvedValue(undefined)
    store.set('organizations/o1', { name: 'Радуга', country: 'UZ' })

    app = Fastify({ logger: false })
    app.addHook('onRequest', async (request) => {
      ;(request as unknown as { user: unknown }).user = { uid: 'p1' }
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

  const post = async (url: string, payload: Record<string, unknown>) => {
    const res = await app.inject({ method: 'POST', url, payload })
    await settle()
    return res
  }
  const book = async () => {
    const res = await post('/marketplace/organizations/o1/bookings', {
      specialistId: 's1',
      serviceId: null,
      childId: 'c1',
      ...slot,
    })
    return res.json().bookingId as string
  }

  it('uses that zone for a new booking and for booking again', async () => {
    const first = await book()
    await post(`/marketplace/organizations/o1/bookings/${first}/rebook`, {
      ...slot,
      slotId: 'slot2',
      date: '2099-12-12',
    })

    expect(calendar.upsert).toHaveBeenCalledTimes(2)
    for (const [, event] of calendar.upsert.mock.calls) expect(event).toEqual(inTashkent)
  })

  it('uses that zone when the visit is moved', async () => {
    const bookingId = await book()

    const res = await app.inject({
      method: 'PUT',
      url: `/marketplace/organizations/o1/bookings/${bookingId}/reschedule`,
      payload: { slotId: 'slot3', date: '2099-12-19', startTime: '12:00', endTime: '12:30' },
    })
    await settle()

    expect(res.statusCode).toBe(200)
    expect(calendar.update).toHaveBeenCalledWith('test-token', 'event1', inTashkent)
  })
})
