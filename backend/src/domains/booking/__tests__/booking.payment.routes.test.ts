/**
 * Booking with a price, end to end through the real routes: the parent gets a payment link
 * and the slot is held; canceling before paying closes the invoice.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import Fastify from 'fastify'
import type { FastifyInstance } from 'fastify'
import { createMemoryDb } from '../../payments/__tests__/memoryDb.js'

type Member = { uid: string; role: 'org_admin' | 'specialist'; branchId?: string | null }
let member: Member = { uid: 'admin1', role: 'org_admin', branchId: null }
vi.mock('../../../infrastructure/auth/rbac.js', () => ({
  requireOrgMember: async () => member,
  memberBranchScope: (m: Member) => m.branchId ?? null,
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
vi.mock('../../../infrastructure/calendar/calendarSync.service.js', () => ({
  getParentCalendarAuth: async () => ({ connected: false }),
  upsertCalendarEvent: vi.fn(),
  deleteCalendarEvent: vi.fn(),
}))
vi.mock('../../payments/providers/registry.js', () => ({ getOrgPaymentProvider: vi.fn() }))

const { db, store } = createMemoryDb()
vi.mock('../../../infrastructure/database/firebase.js', () => ({ getFirestore: () => db }))
import { getOrgPaymentProvider } from '../../payments/providers/registry.js'

let providerFails = false
const provider = {
  name: 'finik',
  createInvoice: async () => {
    if (providerFails) throw new Error('Finik is down')
    return { providerPaymentId: 'fin-1', paymentUrl: 'https://pay/fin-1', status: 'pending' }
  },
  cancelInvoice: vi.fn(async () => {}),
  getPaymentStatus: async () => 'pending',
}

const body = (over: Record<string, unknown> = {}) => ({
  specialistId: 's1',
  serviceId: 'svc1',
  slotId: 'slot1',
  date: '2099-12-05',
  startTime: '10:30',
  endTime: '11:00',
  childId: 'c1',
  ...over,
})

describe('booking with a price (routes)', () => {
  let app: FastifyInstance
  beforeEach(async () => {
    store.clear()
    providerFails = false
    member = { uid: 'admin1', role: 'org_admin', branchId: null }
    provider.cancelInvoice.mockClear()
    vi.mocked(getOrgPaymentProvider).mockResolvedValue(provider as never)
    store.set('organizations/o1', { name: 'Радуга' })
    store.set('organizations/o1/specialistServices/svc1', {
      name: 'Логопед',
      price: 1500,
      currency: 'KGS',
      intakeFormId: null,
    })
    store.set('organizations/o1/specialistServices/free', {
      name: 'Знакомство',
      price: 0,
      currency: 'KGS',
    })
    app = Fastify({ logger: false })
    app.addHook('onRequest', async (request) => {
      ;(request as unknown as { user: unknown }).user = { uid: 'p1', email: 'p1@example.com' }
    })
    const { bookingRoute } = await import('../booking.routes.js')
    await app.register(bookingRoute)
    await app.ready()
  })
  afterEach(async () => {
    await app.close()
  })

  const book = (over: Record<string, unknown> = {}) =>
    app.inject({
      method: 'POST',
      url: '/marketplace/organizations/o1/bookings',
      payload: body(over),
    })
  const bookingDocs = () =>
    [...store.entries()].filter(([p]) => /^organizations\/o1\/bookings\/[^/]+$/.test(p))
  const invoiceDocs = () =>
    [...store.entries()].filter(([p]) => /^organizations\/o1\/invoices\/[^/]+$/.test(p))

  it('answers with a payment link, and holds the slot for a day', async () => {
    const res = await book()

    expect(res.statusCode).toBe(201)
    const { bookingId, payment } = res.json()
    expect(payment).toMatchObject({
      paymentUrl: 'https://pay/fin-1',
      amount: 1500,
      currency: 'KGS',
    })
    expect(Date.parse(payment.dueAt) - Date.now()).toBeGreaterThan(23.9 * 3_600_000)
    expect(store.get(`organizations/o1/bookings/${bookingId}`)).toMatchObject({
      paymentStatus: 'pending',
      invoiceId: payment.invoiceId,
    })
    expect(store.get('organizations/o1/slots/slot1')?.status).toBe('booked')
  })

  it('a free service books exactly as before', async () => {
    const res = await book({ serviceId: 'free' })

    expect(res.statusCode).toBe(201)
    expect(res.json().payment).toBeNull()
    expect(invoiceDocs()).toHaveLength(0)
  })

  it('a booking without a service books as before', async () => {
    const res = await book({ serviceId: null })
    expect(res.statusCode).toBe(201)
    expect(res.json().payment).toBeNull()
  })

  it('an organization without Finik books as before', async () => {
    vi.mocked(getOrgPaymentProvider).mockResolvedValue(null as never)
    const res = await book()

    expect(res.statusCode).toBe(201)
    expect(res.json().payment).toBeNull()
    expect(bookingDocs()[0][1].paymentStatus).toBeUndefined()
  })

  it('still books when Finik fails, and a person is told', async () => {
    providerFails = true
    const res = await book()

    expect(res.statusCode).toBe(201)
    expect(res.json().payment).toBeNull()
    expect([...store.keys()].some((k) => k.startsWith('paymentIncidents/'))).toBe(true)
  })

  it('does not make a second booking or invoice for the same slot', async () => {
    await book()
    const again = await book()

    expect(again.statusCode).toBe(409)
    expect(invoiceDocs()).toHaveLength(1)
  })

  it('canceling before paying closes the invoice', async () => {
    const { bookingId, payment } = (await book()).json()

    const res = await app.inject({
      method: 'PUT',
      url: `/marketplace/organizations/o1/bookings/${bookingId}/cancel`,
      payload: { reason: 'передумали' },
    })

    expect(res.statusCode).toBe(200)
    await vi.waitFor(() =>
      expect(store.get(`organizations/o1/invoices/${payment.invoiceId}`)?.status).toBe('canceled')
    )
    expect(store.get(`organizations/o1/bookings/${bookingId}`)?.paymentStatus).toBe('released')
    expect(store.get('organizations/o1/slots/slot1')?.status).toBe('available')
  })

  it('the organization canceling an unpaid booking closes the invoice too', async () => {
    const { bookingId, payment } = (await book()).json()

    const res = await app.inject({
      method: 'PUT',
      url: `/orgs/o1/bookings/${bookingId}/status`,
      payload: { status: 'cancelled', cancelReason: 'болезнь специалиста' },
    })

    expect(res.statusCode).toBe(200)
    await vi.waitFor(() =>
      expect(store.get(`organizations/o1/invoices/${payment.invoiceId}`)?.status).toBe('canceled')
    )
  })

  it('canceling a booking that was paid does not touch the money', async () => {
    const { bookingId, payment } = (await book()).json()
    store.set(`organizations/o1/invoices/${payment.invoiceId}`, {
      ...(store.get(`organizations/o1/invoices/${payment.invoiceId}`) as object),
      status: 'paid',
    })
    store.set(`organizations/o1/bookings/${bookingId}`, {
      ...(store.get(`organizations/o1/bookings/${bookingId}`) as object),
      paymentStatus: 'paid',
    })

    await app.inject({
      method: 'PUT',
      url: `/marketplace/organizations/o1/bookings/${bookingId}/cancel`,
      payload: {},
    })

    expect(store.get(`organizations/o1/invoices/${payment.invoiceId}`)?.status).toBe('paid')
    expect(provider.cancelInvoice).not.toHaveBeenCalled()
  })
})
