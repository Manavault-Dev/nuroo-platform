/**
 * Taking money by hand, end to end: the real routes, rules and transactions over an in-memory
 * Firestore. Today is fixed at 5 December 2026.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import Fastify from 'fastify'
import type { FastifyInstance } from 'fastify'
import { resetStore, store } from '../../expenses/__tests__/fakeFirestore.js'

type Member = { uid: string; role: 'org_admin' | 'specialist'; branchId?: string | null }
let member: Member = { uid: 'admin1', role: 'org_admin', branchId: null }

vi.mock('../../../infrastructure/auth/rbac.js', () => ({
  requireOrgAdmin: async (
    _req: unknown,
    reply: { code: (n: number) => { send: (b: unknown) => void } }
  ) => {
    if (member.role !== 'org_admin') {
      reply.code(403).send({ error: 'Only organization admins can perform this action' })
      return null
    }
    return member
  },
  memberBranchScope: (m: Member) => m.branchId ?? null,
}))

const pushes = vi.hoisted(() => ({ calls: [] as Array<Record<string, unknown>>, fail: false }))
vi.mock('../../../modules/notifications/notification.service.js', () => ({
  dispatch: vi.fn(async (payload: Record<string, unknown>) => {
    if (pushes.fail) throw new Error('push provider down')
    pushes.calls.push(payload)
  }),
}))

vi.mock('../../../infrastructure/database/firebase.js', async () => {
  const { fakeFirestore } = await import('../../expenses/__tests__/fakeFirestore.js')
  return { getFirestore: () => fakeFirestore }
})

async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({ logger: false })
  const { invoicePaymentsRoutes } = await import('../invoicePayments.routes.js')
  await app.register(invoicePaymentsRoutes)
  await app.ready()
  return app
}

const ts = (iso: string) => ({ toDate: () => new Date(iso) })
function invoice(id = 'i1', over: Record<string, unknown> = {}) {
  store.set(`organizations/o1/invoices/${id}`, {
    orgId: 'o1',
    parentId: 'p1',
    childId: 'c1',
    amount: 10000,
    currency: 'KGS',
    description: 'Декабрь',
    dueDate: '2026-12-10',
    status: 'pending',
    sourceType: 'monthly_tuition',
    branchId: null,
    refunds: [],
    createdBy: 'system',
    createdAt: ts('2026-12-01T06:00:00Z'),
    updatedAt: ts('2026-12-01T06:00:00Z'),
    ...over,
  })
}

const payments = (): Array<Record<string, unknown> & { id: string }> =>
  [...store.entries()]
    .filter(([p]) => p.startsWith('organizations/o1/payments/'))
    .map(([path, data]) => ({ id: path.split('/').pop()!, ...data }))
const stored = (id = 'i1') => store.get(`organizations/o1/invoices/${id}`)!
const events = (id = 'i1') =>
  [...store.entries()]
    .filter(([p]) => p.startsWith(`organizations/o1/invoices/${id}/events/`))
    .map(([, d]) => d)

describe('payments by hand', () => {
  let app: FastifyInstance
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-05T06:00:00Z'))
    resetStore()
    pushes.calls.length = 0
    pushes.fail = false
    member = { uid: 'admin1', role: 'org_admin', branchId: null }
    invoice()
    app = await buildApp()
  })
  afterEach(async () => {
    await app.close()
    vi.useRealTimers()
  })

  const pay = (body: Record<string, unknown>, id = 'i1') =>
    app.inject({ method: 'POST', url: `/orgs/o1/invoices/${id}/payments`, payload: body })
  const list = (id = 'i1') => app.inject({ method: 'GET', url: `/orgs/o1/invoices/${id}/payments` })
  const take = (
    paymentId: string,
    body: Record<string, unknown> = { reason: 'ошиблись ребёнком' }
  ) => app.inject({ method: 'POST', url: `/orgs/o1/payments/${paymentId}/void`, payload: body })

  describe('telling the parent', () => {
    it('sends "payment accepted" with what is left on that invoice', async () => {
      invoice('i1', { childName: 'Айлин' })

      await pay({ amount: 4000, method: 'cash' })

      expect(pushes.calls).toHaveLength(1)
      expect(pushes.calls[0]).toMatchObject({ userId: 'p1', type: 'payment_received' })
      const body = (pushes.calls[0].body as string).replace(/\s/g, ' ')
      expect(body).toContain('Айлин: получено 4 000 KGS')
      expect(body).toContain('Остаток к оплате: 6 000 KGS')
    })

    it('says nothing is owed when the rest is paid', async () => {
      await pay({ amount: 10000, method: 'cash' })

      expect(pushes.calls[0].body).toMatch(/Задолженности нет/)
    })

    it('each payment is its own message', async () => {
      await pay({ amount: 4000, method: 'cash' })
      await pay({ amount: 6000, method: 'cash' })

      expect(pushes.calls).toHaveLength(2)
      expect(pushes.calls[0].dedupKey).not.toBe(pushes.calls[1].dedupKey)
    })

    it('has nobody to tell when the invoice has no parent in the app', async () => {
      invoice('i1', { parentId: '' })

      const res = await pay({ amount: 4000, method: 'cash' })

      expect(res.statusCode).toBe(201)
      expect(pushes.calls).toHaveLength(0)
    })

    it('a refused payment is not announced', async () => {
      const res = await pay({ amount: 999999, method: 'cash' })

      expect(res.statusCode).toBeGreaterThanOrEqual(400)
      expect(pushes.calls).toHaveLength(0)
    })

    it('a push that fails does not fail the payment', async () => {
      pushes.fail = true
      const log = vi.spyOn(console, 'error').mockImplementation(() => {})

      const res = await pay({ amount: 4000, method: 'cash' })

      expect(res.statusCode).toBe(201)
      expect(payments()).toHaveLength(1)
      log.mockRestore()
    })
  })

  describe('recording', () => {
    it('takes a part, leaves the invoice open, and keeps who took it and how', async () => {
      const res = await pay({ amount: 4000, method: 'cash', note: 'принесла мама' })

      expect(res.statusCode).toBe(201)
      expect(res.json().payment).toMatchObject({
        amount: 4000,
        method: 'cash',
        date: '2026-12-05',
        note: 'принесла мама',
        recordedBy: 'admin1',
        source: 'manual',
        voided: false,
      })
      expect(res.json().invoice).toMatchObject({
        paidAmount: 4000,
        status: 'pending',
        paymentState: 'partial',
      })
      expect(stored().ledger).toBe(true)
      expect(payments()).toHaveLength(1)
    })

    it('marks the invoice paid, on the day, when the rest comes', async () => {
      await pay({ amount: 4000, method: 'cash', date: '2026-12-02' })

      const res = await pay({ amount: 6000, method: 'bank_transfer', date: '2026-12-04' })

      expect(res.json().invoice).toMatchObject({
        paidAmount: 10000,
        status: 'paid',
        paymentState: 'paid',
      })
      expect(stored().status).toBe('paid')
      expect(stored().paidAmount).toBe(10000)
      expect((stored().paidAt as { toDate: () => Date }).toDate().toISOString().slice(0, 10)).toBe(
        '2026-12-04'
      )
      expect(
        payments()
          .map((p) => p.method)
          .sort()
      ).toEqual(['bank_transfer', 'cash'])
    })

    it('keeps an overdue invoice overdue through a part payment', async () => {
      invoice('late', { dueDate: '2026-11-20', status: 'overdue' })
      const res = await pay({ amount: 2000, method: 'cash' }, 'late')
      expect(res.json().invoice).toMatchObject({
        status: 'overdue',
        paymentState: 'overdue',
        paidAmount: 2000,
      })
    })

    it('refuses more than is owed, and says how much is', async () => {
      await pay({ amount: 4000, method: 'cash' })

      const res = await pay({ amount: 6000.01, method: 'cash' })

      expect(res.statusCode).toBe(400)
      expect(res.json()).toMatchObject({ code: 'EXCEEDS_REMAINING', remaining: 6000 })
      expect(payments()).toHaveLength(1)
    })

    it('refuses an invoice that is paid, canceled or for a booking', async () => {
      invoice('paid', { status: 'paid', paidAmount: 10000 })
      invoice('canceled', { status: 'canceled' })
      invoice('booking', { sourceType: 'booking' })

      expect((await pay({ amount: 100, method: 'cash' }, 'paid')).json().code).toBe('NOT_OWED')
      expect((await pay({ amount: 100, method: 'cash' }, 'canceled')).json().code).toBe('NOT_OWED')
      const booking = await pay({ amount: 100, method: 'cash' }, 'booking')
      expect(booking.statusCode).toBe(409)
      expect(booking.json().code).toBe('SOURCE_NOT_SUPPORTED')
      expect((await pay({ amount: 100, method: 'cash' }, 'nope')).statusCode).toBe(404)
      expect(payments()).toHaveLength(0)
    })

    it('cannot record the same money twice, one click after another or both at once', async () => {
      const first = await pay({ amount: 10000, method: 'cash' })
      const again = await pay({ amount: 10000, method: 'cash' })
      expect(first.statusCode).toBe(201)
      expect(again.statusCode).toBe(409)

      invoice('i2')
      const both = await Promise.all([
        pay({ amount: 10000, method: 'cash' }, 'i2'),
        pay({ amount: 10000, method: 'cash' }, 'i2'),
      ])
      expect(both.map((r) => r.statusCode).sort()).toEqual([201, 409])
      expect(payments().filter((p) => p.invoiceId === 'i2')).toHaveLength(1)
    })

    it.each([
      ['a zero amount', { amount: 0, method: 'cash' }],
      ['a negative amount', { amount: -5, method: 'cash' }],
      ['three decimals', { amount: 1.005, method: 'cash' }],
      ['Finik, which only the system records', { amount: 100, method: 'finik' }],
      ['an unknown method', { amount: 100, method: 'barter' }],
      ['a made-up date', { amount: 100, method: 'cash', date: '2026-02-30' }],
      ['a field it should not have', { amount: 100, method: 'cash', recordedBy: 'x' }],
    ])('is refused with %s', async (_label, body) => {
      const res = await pay(body)
      expect(res.statusCode).toBe(400)
      expect(res.json().code).toBe('VALIDATION_ERROR')
    })

    it('is not dated in the future, and is dated today when no day is given', async () => {
      const future = await pay({ amount: 100, method: 'cash', date: '2026-12-06' })
      expect(future.statusCode).toBe(400)
      expect(future.json().code).toBe('DATE_IN_FUTURE')

      const today = await pay({ amount: 100, method: 'cash' })
      expect(today.json().payment.date).toBe('2026-12-05')
    })

    it("goes into the invoice's history", async () => {
      await pay({ amount: 4000, method: 'cash', note: 'мама' })
      expect(events()).toEqual([
        expect.objectContaining({
          type: 'payment_recorded',
          cause: 'staff_payment',
          actorId: 'admin1',
          amount: 4000,
          note: 'cash: мама',
        }),
      ])
    })

    it('is for admins only, and an admin of one branch can only take payments of that branch', async () => {
      member = { uid: 's1', role: 'specialist' }
      expect((await pay({ amount: 100, method: 'cash' })).statusCode).toBe(403)

      invoice('b1', { branchId: 'b1' })
      invoice('b2', { branchId: 'b2' })
      member = { uid: 'admin2', role: 'org_admin', branchId: 'b1' }
      expect((await pay({ amount: 100, method: 'cash' }, 'b2')).statusCode).toBe(404)
      expect((await pay({ amount: 100, method: 'cash' }, 'b1')).statusCode).toBe(201)
    })
  })

  describe('the list', () => {
    it('shows every payment, oldest first, with those taken back', async () => {
      const a = (await pay({ amount: 3000, method: 'cash', date: '2026-12-03' })).json().payment
      await pay({ amount: 2000, method: 'card', date: '2026-12-01' })
      await take(a.id)

      const body = (await list()).json()

      expect(
        body.payments.map((p: { date: string; voided: boolean }) => [p.date, p.voided])
      ).toEqual([
        ['2026-12-01', false],
        ['2026-12-03', true],
      ])
      expect(body.invoice.paidAmount).toBe(2000)
    })

    it('shows an invoice Finik paid before payments were recorded as the one payment it was', async () => {
      invoice('old', {
        status: 'paid',
        paidAt: ts('2026-11-12T06:00:00Z'),
        providerPaymentId: 'fin-1',
      })

      const body = (await list('old')).json()

      expect(body.payments).toHaveLength(1)
      expect(body.payments[0]).toMatchObject({
        method: 'finik',
        amount: 10000,
        date: '2026-11-12',
        source: 'provider',
        transactionId: 'fin-1',
      })
      expect(body.invoice.paymentState).toBe('paid')
    })

    it('is empty for an invoice nobody paid, and 404 for one that does not exist', async () => {
      expect((await list()).json().payments).toEqual([])
      expect((await list('nope')).statusCode).toBe(404)
    })
  })

  describe('taking a payment back', () => {
    it('puts the invoice back to owing, keeps the payment in the history with its reason', async () => {
      const paid = (await pay({ amount: 10000, method: 'cash' })).json().payment
      expect(stored().status).toBe('paid')

      const res = await take(paid.id, { reason: 'не тот ребёнок' })

      expect(res.statusCode).toBe(200)
      expect(res.json().invoice).toMatchObject({ paidAmount: 0, status: 'pending' })
      expect(res.json().payment).toMatchObject({
        voided: true,
        voidReason: 'не тот ребёнок',
        voidedBy: 'admin1',
      })
      expect(stored().paidAt).toBeNull()
      expect(payments()).toHaveLength(1)
      expect(events().map((e) => e.type)).toEqual(['payment_recorded', 'payment_voided'])
    })

    it('makes an invoice overdue again when its day has passed', async () => {
      invoice('late', { dueDate: '2026-11-20', status: 'overdue' })
      const paid = (await pay({ amount: 10000, method: 'cash' }, 'late')).json().payment

      const res = await take(paid.id)

      expect(res.json().invoice.status).toBe('overdue')
    })

    it('keeps what else was paid on the invoice', async () => {
      await pay({ amount: 4000, method: 'cash' })
      const second = (await pay({ amount: 6000, method: 'cash' })).json().payment

      const res = await take(second.id)

      expect(res.json().invoice).toMatchObject({ paidAmount: 4000, status: 'pending' })
    })

    it('lets the money be taken again after it was taken back', async () => {
      const first = (await pay({ amount: 10000, method: 'cash' })).json().payment
      await take(first.id)
      expect((await pay({ amount: 10000, method: 'bank_transfer' })).statusCode).toBe(201)
    })

    it('is asked for a reason, and cannot be done twice', async () => {
      const paid = (await pay({ amount: 100, method: 'cash' })).json().payment

      expect((await take(paid.id, {})).json().code).toBe('VALIDATION_ERROR')
      expect((await take(paid.id, { reason: 'x' })).statusCode).toBe(400)
      expect((await take(paid.id)).statusCode).toBe(200)
      expect((await take(paid.id)).json().code).toBe('ALREADY_VOIDED')
    })

    it('does not take back a Finik payment (that money is refunded), nor one with refunds', async () => {
      store.set('organizations/o1/payments/provider_i9', {
        invoiceId: 'i9',
        amount: 10000,
        method: 'finik',
        source: 'provider',
        date: '2026-12-01',
        voided: false,
      })
      expect((await take('provider_i9')).json().code).toBe('NOT_MANUAL')

      const paid = (await pay({ amount: 10000, method: 'cash' })).json().payment
      store.set('organizations/o1/invoices/i1', {
        ...stored(),
        refunds: [
          {
            id: 'r1',
            amount: 500,
            reason: 'x',
            method: 'cash',
            at: ts('2026-12-05T06:00:00Z'),
            byUid: 'a',
          },
        ],
      })
      expect((await take(paid.id)).json().code).toBe('HAS_REFUNDS')
      expect((await take('nope')).statusCode).toBe(404)
    })

    it("is for admins only, and an admin of one branch cannot touch another branch's payment", async () => {
      invoice('b2', { branchId: 'b2' })
      const paid = (await pay({ amount: 100, method: 'cash' }, 'b2')).json().payment

      member = { uid: 's1', role: 'specialist' }
      expect((await take(paid.id)).statusCode).toBe(403)
      member = { uid: 'admin2', role: 'org_admin', branchId: 'b1' }
      expect((await take(paid.id)).statusCode).toBe(404)
    })
  })

  describe('an invoice with payments', () => {
    it('cannot be canceled until the payments are taken back', async () => {
      const { cancelInvoice } = await import('../invoice.service.js')
      const db = (await import('../../expenses/__tests__/fakeFirestore.js')).fakeFirestore
      await pay({ amount: 100, method: 'cash' })

      await expect(cancelInvoice(db as never, 'o1', 'i1', 'admin1')).rejects.toThrow(
        /Cannot cancel an invoice that has payments/
      )
    })
  })

  describe('money Finik reports', () => {
    it('is written to the ledger as the whole invoice, once, and marks the invoice paid by it', async () => {
      const { updateInvoiceStatus } = await import('../invoice.service.js')
      const db = (await import('../../expenses/__tests__/fakeFirestore.js')).fakeFirestore

      await updateInvoiceStatus(
        db as never,
        'o1',
        'i1',
        'paid',
        new Date('2026-12-04T06:00:00Z'),
        'tx-1'
      )
      await updateInvoiceStatus(
        db as never,
        'o1',
        'i1',
        'paid',
        new Date('2026-12-04T06:00:00Z'),
        'tx-1'
      )

      expect(payments()).toHaveLength(1)
      expect(payments()[0]).toMatchObject({
        id: 'provider_i1',
        amount: 10000,
        method: 'finik',
        source: 'provider',
        date: '2026-12-04',
        transactionId: 'tx-1',
        recordedBy: 'provider',
      })
      expect(stored()).toMatchObject({ status: 'paid', paidAmount: 10000, ledger: true })
    })
  })
})
