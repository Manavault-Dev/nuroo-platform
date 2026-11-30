/**
 * The payment webhook must never lose or corrupt a payment.
 *
 * Real route, real invoice service, over an in-memory Firestore that keeps what is
 * written (dates become timestamps, as in the real one). These cases are what a payment
 * provider does in practice: sends the same event twice, sends a status update after the
 * payment, delivers while our database is down, and names an invoice we do not have.
 */
import crypto from 'crypto'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import Fastify from 'fastify'
import type { FastifyInstance } from 'fastify'

const SECRET = 'reliability-secret'
vi.mock('../../../config/index.js', () => ({ config: { FINIK_WEBHOOK_SECRET: SECRET } }))

const sentry = vi.hoisted(() => ({ captureMessage: vi.fn(), captureException: vi.fn() }))
vi.mock('@sentry/node', () => sentry)

vi.mock('firebase-admin', () => ({
  default: {
    firestore: {
      FieldValue: { serverTimestamp: () => new Date('2026-12-01T10:00:00Z'), increment: () => 1 },
    },
  },
}))
vi.mock('../../courses/courseAccess.service.js', () => ({
  grantCourseEntitlement: vi.fn(),
  createEnrollmentFromEntitlement: vi.fn(),
  publicCoursePayload: vi.fn(),
}))

// ── in-memory Firestore ─────────────────────────────────────────────────────

type Data = Record<string, unknown>
const store = new Map<string, Data>()
let counter = 0
/** paths whose next write fails, like a database that is briefly unavailable */
const failWrites = new Set<string>()

const toStored = (data: Data): Data =>
  Object.fromEntries(
    Object.entries(data).map(([k, v]) => [k, v instanceof Date ? { toDate: () => v } : v])
  )

function docRef(path: string) {
  return {
    id: path.split('/').pop()!,
    get: async () => ({
      exists: store.has(path),
      id: path.split('/').pop(),
      data: () => store.get(path),
    }),
    set: async (data: Data, options?: { merge?: boolean }) => {
      if (failWrites.has(path)) throw new Error('UNAVAILABLE')
      store.set(
        path,
        options?.merge ? { ...(store.get(path) ?? {}), ...toStored(data) } : toStored(data)
      )
    },
    update: async (patch: Data) => {
      if (failWrites.has(path)) throw new Error('UNAVAILABLE')
      if (!store.has(path)) throw new Error(`NOT_FOUND ${path}`)
      store.set(path, { ...store.get(path)!, ...toStored(patch) })
    },
  }
}
const collectionRef = (path: string) => ({
  add: async (data: Data) => {
    const id = `auto${++counter}`
    store.set(`${path}/${id}`, toStored(data))
    return docRef(`${path}/${id}`)
  },
  doc: (id?: string) => docRef(`${path}/${id ?? `auto${++counter}`}`),
})
vi.mock('../../../infrastructure/database/firebase.js', () => ({
  getFirestore: () => ({ doc: docRef, collection: collectionRef }),
}))

// ── helpers ─────────────────────────────────────────────────────────────────

const sign = (payload: Record<string, unknown>) =>
  crypto.createHmac('sha256', SECRET).update(JSON.stringify(payload)).digest('hex')

async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({ logger: false })
  const { webhookRoutes } = await import('../webhook.routes.js')
  await app.register(webhookRoutes)
  await app.ready()
  return app
}

const INVOICE = 'organizations/o1/invoices/inv1'
const seedInvoice = (status = 'pending') =>
  store.set(
    INVOICE,
    toStored({
      orgId: 'o1',
      parentId: 'p1',
      childId: 'c1',
      amount: 5000,
      currency: 'KGS',
      description: 'Ноябрь',
      dueDate: '2026-11-30',
      status,
      createdBy: 'admin1',
      createdAt: new Date('2026-11-01T00:00:00Z'),
      updatedAt: new Date('2026-11-01T00:00:00Z'),
    })
  )
const status = () => store.get(INVOICE)?.status
const incidents = () => [...store.entries()].filter(([p]) => p.startsWith('paymentIncidents/'))
const feedEntries = () => [...store.keys()].filter((p) => p.startsWith('children/c1/activityFeed/'))

describe('payment webhook reliability', () => {
  let app: FastifyInstance
  beforeEach(async () => {
    store.clear()
    failWrites.clear()
    sentry.captureMessage.mockClear()
    seedInvoice()
    app = await buildApp()
  })
  afterEach(async () => {
    await app.close()
  })

  const send = (event: Record<string, unknown>) =>
    app.inject({
      method: 'POST',
      url: '/webhooks/finik',
      headers: { 'content-type': 'application/json', 'x-signature': sign(event) },
      payload: event,
    })
  const event = (over: Record<string, unknown> = {}) => ({
    reference: 'o1__inv1',
    transactionId: 'txn1',
    status: 'completed',
    ...over,
  })

  it('marks the invoice paid, once', async () => {
    const res = await send(event())

    expect(res.statusCode).toBe(200)
    expect(status()).toBe('paid')
    expect(store.get(INVOICE)?.paidAt).toBeDefined()
  })

  it('a repeated delivery of the same event changes nothing', async () => {
    await send(event())
    const paidAt = (store.get(INVOICE)?.paidAt as { toDate: () => Date }).toDate()
    const feedBefore = feedEntries().length

    const again = await send(event())

    expect(again.json()).toMatchObject({ ok: true, idempotent: true })
    expect(feedEntries()).toHaveLength(feedBefore)
    expect((store.get(INVOICE)?.paidAt as { toDate: () => Date }).toDate()).toEqual(paidAt)
  })

  it('a "pending" update for a payment must not hide the "paid" one that follows', async () => {
    await send(event({ status: 'pending' }))
    expect(status()).toBe('pending')

    await send(event({ status: 'completed' })) // the same payment, now paid

    expect(status()).toBe('paid')
  })

  it('a late "failed" or "expired" update never turns a paid invoice back', async () => {
    await send(event({ transactionId: 'txn1', status: 'completed' }))

    await send(event({ transactionId: 'txn1', status: 'failed' }))
    await send(event({ transactionId: 'txn2', status: 'expired' }))

    expect(status()).toBe('paid')
  })

  it('does not lose a payment when our database fails: answers with an error so it is sent again', async () => {
    failWrites.add(INVOICE)

    const first = await send(event())
    expect(first.statusCode).toBe(500)
    expect(status()).toBe('pending')

    failWrites.clear() // the database is back; the provider delivers again
    const retry = await send(event())

    expect(retry.statusCode).toBe(200)
    expect(status()).toBe('paid')
  })

  it('an invoice we do not have is recorded as an incident, not silently dropped', async () => {
    const res = await send(event({ reference: 'o1__ghost', transactionId: 'txnX' }))

    expect(res.statusCode).toBe(200) // retrying cannot fix it
    expect(incidents()).toHaveLength(1)
    expect(incidents()[0][1]).toMatchObject({
      kind: 'invoice_not_found',
      invoiceId: 'ghost',
      orgId: 'o1',
      transactionId: 'txnX',
    })
    expect(sentry.captureMessage).toHaveBeenCalled()
  })

  it('a payment with no organization in it is recorded too', async () => {
    const res = await send({ PaymentId: 'pay-77', status: 'completed' })

    expect(res.statusCode).toBe(200)
    expect(incidents()[0][1]).toMatchObject({ kind: 'unmatched_payment', transactionId: 'pay-77' })
  })

  it('checks the signature over the exact bytes sent, not over a re-written copy', async () => {
    // Key order and spacing the way another system writes JSON: not what JSON.stringify makes.
    const raw = '{ "status" : "completed",\n  "transactionId":"txn1", "reference": "o1__inv1" }'
    const signature = crypto.createHmac('sha256', SECRET).update(raw).digest('hex')

    const res = await app.inject({
      method: 'POST',
      url: '/webhooks/finik',
      headers: { 'content-type': 'application/json', 'x-signature': signature },
      payload: raw,
    })

    expect(res.statusCode).toBe(200)
    expect(status()).toBe('paid')
  })

  it('refuses a body that is not JSON', async () => {
    const raw = 'not json at all'
    const res = await app.inject({
      method: 'POST',
      url: '/webhooks/finik',
      headers: {
        'content-type': 'application/json',
        'x-signature': crypto.createHmac('sha256', SECRET).update(raw).digest('hex'),
      },
      payload: raw,
    })

    expect(res.statusCode).toBe(400)
    expect(status()).toBe('pending')
  })

  it('a bad signature changes nothing and records nothing', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/webhooks/finik',
      headers: { 'content-type': 'application/json', 'x-signature': 'ab'.repeat(32) },
      payload: event(),
    })

    expect(res.statusCode).toBe(400)
    expect(status()).toBe('pending')
    expect(incidents()).toHaveLength(0)
  })
})
