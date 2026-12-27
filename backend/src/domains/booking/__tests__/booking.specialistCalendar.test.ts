/**
 * The specialist's Google Calendar follows the booking, and an online service gets a Meet link.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { createMemoryDb } from '../../payments/__tests__/memoryDb.js'

const calendar = vi.hoisted(() => ({
  upsert: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
  meet: vi.fn(),
}))
vi.mock('../../../infrastructure/calendar/calendarSync.service.js', () => ({
  upsertCalendarEvent: calendar.upsert,
  updateCalendarEvent: calendar.update,
  deleteCalendarEvent: calendar.remove,
}))
vi.mock('../../../infrastructure/meetings/google-meet.js', () => ({
  createUniqueLink: calendar.meet,
  createPersistentRoom: vi.fn(),
}))
vi.mock('../../../config/index.js', () => ({ config: {} }))
vi.mock('firebase-admin', () => ({
  default: { firestore: { FieldValue: { serverTimestamp: () => new Date() } } },
}))
vi.mock('../../../modules/notifications/event.dispatcher.js', () => ({
  eventDispatcher: { dispatch: vi.fn() },
}))

const { db, store } = createMemoryDb()
vi.mock('../../../infrastructure/database/firebase.js', () => ({
  getFirestore: () => db,
  getAuth: () => ({ getUser: async () => ({ email: undefined }) }),
}))

const BOOKING = 'organizations/o1/bookings/b1'
const MIRROR = 'userBookings/p1/items/b1'
const TOKEN = 'specialists/s1/integrations/google_calendar'
const LINK = 'https://meet.google.com/abc-defg-hij'

const seed = (over: Record<string, unknown> = {}) => {
  const booking = {
    orgId: 'o1',
    parentId: 'p1',
    specialistId: 's1',
    serviceId: 'svc1',
    date: '2099-12-05',
    startTime: '10:30',
    endTime: '11:00',
    status: 'confirmed',
    notes: 'private note',
    ...over,
  }
  store.set(BOOKING, booking)
  store.set(MIRROR, { ...booking })
}

const sync = async () => {
  const { syncSpecialistCalendar } = await import('../booking.calendar.js')
  return syncSpecialistCalendar(db, 'o1', 'b1')
}

beforeEach(() => {
  store.clear()
  calendar.upsert.mockReset().mockResolvedValue('event1')
  calendar.update.mockReset().mockResolvedValue(undefined)
  calendar.remove.mockReset().mockResolvedValue(undefined)
  calendar.meet.mockReset().mockResolvedValue({ eventId: 'event1', meetingUrl: LINK })
  store.set('organizations/o1', { name: 'Радуга', country: 'UZ' })
  store.set('organizations/o1/specialistServices/svc1', { name: 'Логопед', isOnline: false })
  store.set('users/p1', { fullName: 'Айжан' })
  store.set(TOKEN, { connected: true, refreshToken: 'test-token' })
})

describe('a confirmed visit', () => {
  it('appears on the specialist calendar at the centre time, without the parent notes', async () => {
    seed()

    expect(await sync()).toBeNull()

    expect(calendar.upsert).toHaveBeenCalledWith('test-token', {
      title: 'Логопед · Айжан',
      description: 'Радуга · Nuroo',
      timeZone: 'Asia/Tashkent',
      startDateTime: '2099-12-05T10:30:00',
      endDateTime: '2099-12-05T11:00:00',
    })
    expect(calendar.meet).not.toHaveBeenCalled()
    expect(store.get(BOOKING)).toMatchObject({ specialistEventId: 'event1', meetingUrl: null })
  })

  it('gets a Meet link when the service is online, visible to the parent', async () => {
    seed()
    store.set('organizations/o1/specialistServices/svc1', { name: 'Логопед', isOnline: true })

    expect(await sync()).toBe(LINK)

    expect(calendar.meet).toHaveBeenCalledWith(
      expect.objectContaining({ refreshToken: 'test-token', timeZone: 'Asia/Tashkent' })
    )
    expect(store.get(BOOKING)).toMatchObject({ meetingUrl: LINK, specialistEventId: 'event1' })
    expect(store.get(MIRROR)).toMatchObject({ meetingUrl: LINK })
    expect(store.get(MIRROR)).not.toHaveProperty('specialistEventId')
  })

  it('moves with a reschedule and keeps its link', async () => {
    seed({ specialistEventId: 'event1', meetingUrl: LINK, startTime: '15:00', endTime: '15:30' })

    expect(await sync()).toBe(LINK)

    expect(calendar.update).toHaveBeenCalledWith(
      'test-token',
      'event1',
      expect.objectContaining({ startDateTime: '2099-12-05T15:00:00' })
    )
    expect(calendar.upsert).not.toHaveBeenCalled()
    expect(calendar.meet).not.toHaveBeenCalled()
  })

  it.each(['cancelled', 'no_show'])('leaves the calendar when it becomes %s', async (status) => {
    seed({ status, specialistEventId: 'event1', meetingUrl: LINK })

    await sync()

    expect(calendar.remove).toHaveBeenCalledWith('test-token', 'event1')
    expect(store.get(BOOKING)).toMatchObject({ specialistEventId: null, meetingUrl: null })
    expect(store.get(MIRROR)).toMatchObject({ meetingUrl: null })
  })
})

describe('when nothing should happen', () => {
  it('leaves a request that is not confirmed yet alone', async () => {
    seed({ status: 'pending' })

    await sync()

    expect(calendar.upsert).not.toHaveBeenCalled()
  })

  it('does nothing for a specialist without a connected calendar', async () => {
    seed()
    store.delete(TOKEN)

    expect(await sync()).toBeNull()

    expect(calendar.upsert).not.toHaveBeenCalled()
  })

  it('takes the event back when the booking was cancelled while Google answered', async () => {
    seed()
    calendar.upsert.mockImplementation(async () => {
      store.set(BOOKING, { ...store.get(BOOKING)!, status: 'cancelled' })
      return 'event1'
    })

    await sync()

    expect(calendar.remove).toHaveBeenCalledWith('test-token', 'event1')
    expect(store.get(BOOKING)).not.toHaveProperty('specialistEventId')
  })

  it('shows the calendar as disconnected when Google withdraws access', async () => {
    seed()
    calendar.upsert.mockRejectedValue(new Error('invalid_grant'))

    expect(await sync()).toBeNull()

    expect(store.get(TOKEN)).toMatchObject({ connected: false, refreshToken: null })
  })

  it('does not fail when Google does', async () => {
    seed()
    calendar.upsert.mockRejectedValue(new Error('quota'))

    expect(await sync()).toBeNull()

    expect(store.get(TOKEN)).toMatchObject({ connected: true })
  })
})
