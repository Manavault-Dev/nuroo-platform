import { describe, it, expect, beforeEach, vi } from 'vitest'
import { createMemoryDb } from '../../payments/__tests__/memoryDb.js'

vi.mock('../../../modules/notifications/event.dispatcher.js', () => ({
  eventDispatcher: { dispatch: vi.fn(), deliver: vi.fn() },
}))
vi.mock('../../../infrastructure/database/firebase.js', () => ({
  getAuth: () => ({ getUser: async () => ({ email: undefined }) }),
}))
import { eventDispatcher } from '../../../modules/notifications/event.dispatcher.js'
import { sendDueBookingReminders } from '../bookingReminders.service.js'

const { db, store } = createMemoryDb()

/** A visit on 5 December at 10:30 in Bishkek is 04:30 UTC. */
const START = Date.parse('2099-12-05T04:30:00Z')
const before = (hours: number) => new Date(START - hours * 3_600_000)

const booking = (over: Record<string, unknown> = {}) => ({
  parentId: 'p1',
  specialistId: 's1',
  serviceId: null,
  status: 'confirmed',
  date: '2099-12-05',
  startTime: '10:30',
  endTime: '11:00',
  confirmedAt: '2099-12-01T08:00:00.000Z',
  ...over,
})
const PATH = 'organizations/o1/bookings/b1'
const delivered = () =>
  vi.mocked(eventDispatcher.deliver).mock.calls.map(([e]) => e as unknown as { type: string })
const run = (now: Date, opts: { dryRun?: boolean } = {}) =>
  sendDueBookingReminders(db, { now, ...opts })

beforeEach(() => {
  store.clear()
  vi.mocked(eventDispatcher.deliver).mockClear()
  store.set('organizations/o1', { name: 'Радуга' })
  store.set('users/p1', { fullName: 'Айгуль', email: 'p1@example.com' })
  store.set('users/s1', { fullName: 'Мээрим' })
  store.set(PATH, booking())
})

describe('booking reminders', () => {
  it('reminds the parent a day ahead, by Bishkek time', async () => {
    const result = await run(before(23.9))

    expect(result).toMatchObject({ sent: 1, errors: 0 })
    expect(delivered()).toEqual([
      expect.objectContaining({
        type: 'booking_reminder_24h',
        bookingId: 'b1',
        orgId: 'o1',
        orgName: 'Радуга',
        parentId: 'p1',
        parentEmail: 'p1@example.com',
        specialistName: 'Мээрим',
        startTime: '10:30',
      }),
    ])
  })

  it('counts by the clock of the country the centre is in', async () => {
    // 10:30 in Tashkent is an hour later than 10:30 in Bishkek
    store.set('organizations/o1', { name: 'Радуга', country: 'UZ' })

    await run(before(0.9))
    expect(delivered()).toEqual([])

    await run(before(-0.1))
    expect(delivered().map((e) => e.type)).toEqual(['booking_reminder_1h'])
  })

  it('reminds again an hour ahead', async () => {
    await run(before(0.95))
    expect(delivered().map((e) => e.type)).toEqual(['booking_reminder_1h'])
  })

  it('is silent too early, and when it is already too late to be useful', async () => {
    for (const hours of [30, 24.1, 21, 5, 1.1, 0.25, -1]) await run(before(hours))
    expect(delivered()).toEqual([])
  })

  it('sends each reminder once, however often it runs', async () => {
    await Promise.all([run(before(23.9)), run(before(23.9))])
    await run(before(23.7))
    await run(before(0.9))
    await run(before(0.8))

    expect(delivered().map((e) => e.type)).toEqual(['booking_reminder_24h', 'booking_reminder_1h'])
  })

  it('reminds again about a visit moved to another time', async () => {
    await run(before(23.9))
    store.set(PATH, { ...store.get(PATH)!, startTime: '12:30' })
    await run(before(21.9))

    expect(delivered()).toHaveLength(2)
  })

  it.each(['pending', 'cancelled', 'completed'])(
    'says nothing about a %s booking',
    async (status) => {
      store.set(PATH, booking({ status }))
      await run(before(23.9))
      await run(before(0.9))
      expect(delivered()).toEqual([])
    }
  )

  it('skips a reminder for a booking confirmed after its moment had passed', async () => {
    store.set(PATH, booking({ confirmedAt: before(23).toISOString() }))
    await run(before(22.9))
    expect(delivered()).toEqual([])

    await run(before(0.9))
    expect(delivered().map((e) => e.type)).toEqual(['booking_reminder_1h'])
  })

  it('a dry run counts and marks nothing', async () => {
    const result = await run(before(23.9), { dryRun: true })

    expect(result.sent).toBe(1)
    expect(delivered()).toEqual([])
    await run(before(23.8))
    expect(delivered()).toHaveLength(1)
  })

  it('is not stopped by a record with a broken time', async () => {
    store.set('organizations/o1/bookings/a0', booking({ startTime: undefined }))

    const result = await run(before(23.9))

    expect(result).toMatchObject({ sent: 1, errors: 1 })
  })

  it('goes on when one booking fails', async () => {
    store.set('organizations/o1/bookings/b2', booking({ parentId: 'p2' }))
    vi.mocked(eventDispatcher.deliver).mockRejectedValueOnce(new Error('mail is down'))

    const result = await run(before(23.9))

    expect(result).toMatchObject({ sent: 1, errors: 1 })
  })
})
