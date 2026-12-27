/**
 * The simple books of a center, end to end: plans make the monthly charges by themselves, a
 * person records what was paid, and the board shows who owes what. Real routes, rules and
 * transactions over an in-memory Firestore. Today is fixed at 5 December 2026.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import Fastify from 'fastify'
import type { FastifyInstance } from 'fastify'
import { resetStore, store } from '../../../expenses/__tests__/fakeFirestore.js'
import type { BoardRow } from '../paymentBoard.js'

type Member = { uid: string; role: 'org_admin' | 'specialist'; branchId?: string | null }
let member: Member = { uid: 'admin1', role: 'org_admin', branchId: null }

vi.mock('../../../../infrastructure/auth/rbac.js', () => ({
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
vi.mock('../../../../modules/notifications/notification.service.js', () => ({
  dispatch: vi.fn(async (payload: Record<string, unknown>) => {
    if (pushes.fail) throw new Error('push provider down')
    pushes.calls.push(payload)
  }),
}))

vi.mock('../../../../infrastructure/database/firebase.js', async () => {
  const { fakeFirestore } = await import('../../../expenses/__tests__/fakeFirestore.js')
  return { getFirestore: () => fakeFirestore }
})

async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({ logger: false })
  const { paymentBoardRoutes } = await import('../board.routes.js')
  const { invoiceDeleteRoutes } = await import('../../invoiceDelete.routes.js')
  await app.register(paymentBoardRoutes)
  await app.register(invoiceDeleteRoutes)
  await app.ready()
  return app
}

const ts = (iso: string) => ({ toDate: () => new Date(iso) })
const child = (id: string, over: Record<string, unknown> = {}) =>
  store.set(`organizations/o1/children/${id}`, {
    assigned: true,
    name: id.toUpperCase(),
    branchId: null,
    ...over,
  })
const plan = (amount = 10000, dueDay = 10, from = '2026-12') => ({ fee: { amount, dueDay, from } })
const invoice = (id: string, over: Record<string, unknown> = {}) =>
  store.set(`organizations/o1/invoices/${id}`, {
    orgId: 'o1',
    parentId: '',
    childId: 'c1',
    amount: 10000,
    currency: 'KGS',
    description: 'x',
    dueDate: '2026-12-10',
    periodStart: '2026-12-01',
    status: 'pending',
    sourceType: 'monthly_tuition',
    branchId: null,
    refunds: [],
    paidAmount: 0,
    createdBy: 'system',
    createdAt: ts('2026-12-01T06:00:00Z'),
    updatedAt: ts('2026-12-01T06:00:00Z'),
    ...over,
  })
const invoices = () =>
  [...store.keys()].filter((k) => /^organizations\/o1\/invoices\/[^/]+$/.test(k))
const ledger = () => [...store.keys()].filter((k) => k.startsWith('organizations/o1/payments/'))

describe('the simple books', () => {
  let app: FastifyInstance
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-05T06:00:00Z'))
    resetStore()
    pushes.calls.length = 0
    pushes.fail = false
    member = { uid: 'admin1', role: 'org_admin', branchId: null }
    app = await buildApp()
  })
  afterEach(async () => {
    await app.close()
    vi.useRealTimers()
  })

  const board = async (q = '') =>
    (await app.inject({ method: 'GET', url: `/orgs/o1/payments/board${q}` })).json()
  const row = (b: { rows: Array<{ childId: string }> }, id: string) =>
    b.rows.find((r) => r.childId === id) as unknown as BoardRow
  const call = (method: 'POST' | 'PATCH' | 'PUT' | 'DELETE', url: string, payload?: object) =>
    app.inject({ method, url, payload })

  describe('the monthly charges', () => {
    it('are made by the plan itself, one for each month since it began, without anyone pressing anything', async () => {
      child('c1', plan(10000, 10, '2026-10'))

      const b = await board()

      expect(invoices().sort()).toEqual([
        'organizations/o1/invoices/fee_c1_2026-10',
        'organizations/o1/invoices/fee_c1_2026-11',
        'organizations/o1/invoices/fee_c1_2026-12',
      ])
      expect(store.get('organizations/o1/invoices/fee_c1_2026-11')).toMatchObject({
        amount: 10000,
        dueDate: '2026-11-10',
        status: 'pending',
        sourceType: 'monthly_tuition',
        periodStart: '2026-11-01',
        childId: 'c1',
        parentId: '',
      })
      expect(row(b, 'c1')).toMatchObject({
        state: 'overdue',
        debt: { total: 30000, overdue: 20000 },
        month: { charged: 10000, paid: 0, remaining: 10000 },
      })
      expect(b.totals).toMatchObject({ expected: 10000, received: 0, debt: 30000, overdue: 20000 })
    })

    it('are made once, however many times the board is opened, even at the same moment', async () => {
      child('c1', plan(10000, 10, '2026-10'))
      await Promise.all([board(), board(), board()])
      await board()
      expect(invoices()).toHaveLength(3)
    })

    it('are not made for a child with no plan, or a plan that begins later', async () => {
      child('c1')
      child('c2', plan(5000, 10, '2027-01'))
      const b = await board()
      expect(invoices()).toHaveLength(0)
      expect(row(b, 'c1').state).toBe('none')
      expect(row(b, 'c2').state).toBe('none')
    })

    it('never go back before the month the plan began', async () => {
      child('c1', plan(10000, 10, '2026-12'))
      await board()
      expect(invoices()).toEqual(['organizations/o1/invoices/fee_c1_2026-12'])
    })

    it('leave alone a month that already has an invoice, whatever its state, even a canceled one', async () => {
      child('c1', plan(10000, 10, '2026-10'))
      invoice('legacy-oct', {
        periodStart: '2026-10-01',
        dueDate: '2026-10-10',
        status: 'upcoming',
      })
      invoice('canceled-nov', {
        periodStart: '2026-11-01',
        dueDate: '2026-11-10',
        status: 'canceled',
      })

      await board()

      expect(invoices().sort()).toEqual([
        'organizations/o1/invoices/canceled-nov',
        'organizations/o1/invoices/fee_c1_2026-12',
        'organizations/o1/invoices/legacy-oct',
      ])
    })

    it('are not made for children who are not assigned, and the board shows only the branch of an admin of one', async () => {
      child('c1', plan())
      child('gone', { ...plan(), assigned: false })
      child('b2kid', { ...plan(), branchId: 'b2' })
      member = { uid: 'admin2', role: 'org_admin', branchId: 'b2' }

      const b = await board()

      expect(b.rows.map((r: { childId: string }) => r.childId)).toEqual(['b2kid'])
      expect(invoices()).toEqual(['organizations/o1/invoices/fee_b2kid_2026-12'])
    })
  })

  describe('the parent and the archive', () => {
    it("charges the child's parent, and gives the parent to charges made without one", async () => {
      child('c1', { ...plan(10000, 10, '2026-11'), parentUserId: 'p1' })
      invoice('fee_c1_2026-11', { periodStart: '2026-11-01', dueDate: '2026-11-10' })

      await board()

      expect(store.get('organizations/o1/invoices/fee_c1_2026-11')!.parentId).toBe('p1')
      expect(store.get('organizations/o1/invoices/fee_c1_2026-12')!.parentId).toBe('p1')
    })

    it('keeps a child in the archive on the board, marked, while it still owes, and charges it nothing new', async () => {
      child('gone', {
        ...plan(10000, 10, '2026-10'),
        assigned: false,
        archived: { reason: 'stopped', leftOn: '2026-11-20', parentUserId: 'p1' },
      })
      child('settled', { assigned: false, archived: { reason: 'graduated', leftOn: '2026-10-01' } })
      invoice('fee_gone_2026-11', {
        childId: 'gone',
        periodStart: '2026-11-01',
        dueDate: '2026-11-10',
      })
      invoice('fee_settled_2026-09', {
        childId: 'settled',
        status: 'paid',
        paidAmount: 10000,
        periodStart: '2026-09-01',
        dueDate: '2026-09-10',
      })

      const b = await board()

      expect(b.rows.map((r: { childId: string }) => r.childId)).toEqual(['gone'])
      expect(row(b, 'gone')).toMatchObject({
        archived: { leftOn: '2026-11-20' },
        plan: null,
        parentId: 'p1',
        debt: { total: 10000, overdue: 10000 },
      })
      expect(invoices().sort()).toEqual([
        'organizations/o1/invoices/fee_gone_2026-11',
        'organizations/o1/invoices/fee_settled_2026-09',
      ])
    })

    it("shows a branch admin only their branch's archived debtors", async () => {
      child('gone', { assigned: false, branchId: 'b1', archived: { reason: 'other' } })
      invoice('fee_gone_2026-11', { childId: 'gone', periodStart: '2026-11-01' })
      member = { uid: 'admin2', role: 'org_admin', branchId: 'b2' }
      expect((await board()).rows).toEqual([])
    })
  })

  describe('the board', () => {
    it('puts those who owe first, and adds up the month', async () => {
      child('paid', plan())
      child('late', plan(10000, 1))
      child('none')
      invoice('fee_paid_2026-12', { childId: 'paid', status: 'paid', paidAmount: 10000 })

      const b = await board()

      expect(b.rows.map((r: { childId: string; state: string }) => [r.childId, r.state])).toEqual([
        ['late', 'overdue'],
        ['paid', 'paid'],
        ['none', 'none'],
      ])
      expect(b.totals).toMatchObject({
        expected: 20000,
        received: 10000,
        debt: 10000,
        overdue: 10000,
      })
    })

    it('shows an earlier month as it was, still counting the debt up to it only', async () => {
      child('c1', plan(10000, 10, '2026-10'))
      const b = await board('?month=2026-11')
      expect(row(b, 'c1')).toMatchObject({ debt: { total: 20000 }, month: { charged: 10000 } })
    })

    it('is for admins only and asks for a real month', async () => {
      expect(
        (await app.inject({ method: 'GET', url: '/orgs/o1/payments/board?month=2026-13' })).json()
          .code
      ).toBe('INVALID_MONTH')
      member = { uid: 's1', role: 'specialist' }
      expect((await app.inject({ method: 'GET', url: '/orgs/o1/payments/board' })).statusCode).toBe(
        403
      )
    })
  })

  describe("taking the family's money", () => {
    beforeEach(() => child('c1', plan(10000, 10, '2026-10')))
    const pay = (body: object) =>
      call('POST', '/orgs/o1/children/c1/payments', { month: '2026-12', method: 'cash', ...body })

    it('pays off the oldest month first, then the next', async () => {
      await board()

      const res = await pay({ amount: 15000 })

      expect(res.statusCode).toBe(201)
      expect(res.json().applied).toEqual([
        { invoiceId: 'fee_c1_2026-10', amount: 10000 },
        { invoiceId: 'fee_c1_2026-11', amount: 5000 },
      ])
      expect(store.get('organizations/o1/invoices/fee_c1_2026-10')).toMatchObject({
        status: 'paid',
        paidAmount: 10000,
      })
      expect(store.get('organizations/o1/invoices/fee_c1_2026-11')).toMatchObject({
        paidAmount: 5000,
      })
      expect(ledger()).toHaveLength(2)

      const b = await board()
      expect(row(b, 'c1')).toMatchObject({ debt: { total: 15000 }, state: 'overdue' })
    })

    describe('telling the parent', () => {
      beforeEach(() => {
        store.set('organizations/o1/children/c1', {
          assigned: true,
          name: 'C1',
          branchId: null,
          ...plan(10000, 10, '2026-12'),
        })
      })
      const withParent = async () => {
        await board()
        for (const id of ['fee_c1_2026-12']) {
          store.set(`organizations/o1/invoices/${id}`, {
            ...store.get(`organizations/o1/invoices/${id}`)!,
            parentId: 'p1',
          })
        }
      }

      it('sends "payment accepted" with the amount and what is left', async () => {
        await withParent()

        const res = await pay({ amount: 4000 })

        expect(res.statusCode).toBe(201)
        expect(pushes.calls).toHaveLength(1)
        expect(pushes.calls[0]).toMatchObject({
          userId: 'p1',
          type: 'payment_received',
          title: 'Оплата принята',
        })
        const body = (pushes.calls[0].body as string).replace(/\s/g, ' ')
        expect(body).toContain('получено 4 000 KGS')
        expect(body).toContain('Остаток к оплате: 6 000 KGS')
      })

      it('says there is no debt left when it was paid in full', async () => {
        await withParent()

        await pay({ amount: 10000 })

        expect(pushes.calls[0].body).toMatch(/Задолженности нет/)
      })

      it('sends one message for a payment that covers several months, with the total', async () => {
        store.set('organizations/o1/children/c1', {
          assigned: true,
          name: 'C1',
          branchId: null,
          ...plan(10000, 10, '2026-11'),
        })
        await board()
        for (const id of ['fee_c1_2026-11', 'fee_c1_2026-12']) {
          store.set(`organizations/o1/invoices/${id}`, {
            ...store.get(`organizations/o1/invoices/${id}`)!,
            parentId: 'p1',
          })
        }

        await pay({ amount: 15000 })

        expect(pushes.calls).toHaveLength(1)
        expect((pushes.calls[0].body as string).replace(/\s/g, ' ')).toContain(
          'получено 15 000 KGS'
        )
      })

      it('has nobody to tell when the child has no parent in the app, and the payment still goes through', async () => {
        await board()

        const res = await pay({ amount: 4000 })

        expect(res.statusCode).toBe(201)
        expect(pushes.calls).toHaveLength(0)
      })

      it('a refused payment is not announced', async () => {
        await withParent()

        const res = await pay({ amount: 999999 })

        expect(res.statusCode).toBe(400)
        expect(pushes.calls).toHaveLength(0)
      })

      it('a push that fails does not fail the payment', async () => {
        await withParent()
        pushes.fail = true
        const log = vi.spyOn(console, 'error').mockImplementation(() => {})

        const res = await pay({ amount: 4000 })

        expect(res.statusCode).toBe(201)
        expect(ledger()).toHaveLength(1)
        log.mockRestore()
      })
    })

    it('is dated, and says how it was paid and by whom', async () => {
      await board()
      await pay({ amount: 10000, method: 'bank_transfer', date: '2026-12-03', note: 'мама' })
      expect(store.get(`organizations/o1/payments/${ledger()[0].split('/').pop()}`)).toMatchObject({
        method: 'bank_transfer',
        date: '2026-12-03',
        note: 'мама',
        recordedBy: 'admin1',
        childId: 'c1',
      })
    })

    it('settles the child completely when everything is paid', async () => {
      await board()
      await pay({ amount: 30000 })
      const b = await board()
      expect(row(b, 'c1')).toMatchObject({ state: 'paid', debt: { total: 0 } })
      expect(b.totals).toMatchObject({ received: 10000, debt: 0 })
    })

    it('refuses more than is owed, and says how much is', async () => {
      await board()
      const res = await pay({ amount: 30000.01 })
      expect(res.statusCode).toBe(400)
      expect(res.json()).toMatchObject({ code: 'EXCEEDS_DEBT', debt: 30000 })
      expect(ledger()).toHaveLength(0)
    })

    it('says nothing is owed when it is not', async () => {
      await board()
      await pay({ amount: 30000 })
      const res = await pay({ amount: 100 })
      expect(res.statusCode).toBe(409)
      expect(res.json().code).toBe('NOTHING_OWED')
    })

    it('only pays what was owed up to the month on screen, leaving later months alone', async () => {
      await board()
      const res = await pay({ month: '2026-11', amount: 20000 })
      expect(res.json().applied.map((a: { invoiceId: string }) => a.invoiceId)).toEqual([
        'fee_c1_2026-10',
        'fee_c1_2026-11',
      ])
      expect(store.get('organizations/o1/invoices/fee_c1_2026-12')).toMatchObject({ paidAmount: 0 })
      expect((await pay({ month: '2026-11', amount: 1 })).statusCode).toBe(409)
    })

    it('is not dated in the future and is checked like any payment', async () => {
      await board()
      expect((await pay({ amount: 100, date: '2026-12-06' })).json().code).toBe('DATE_IN_FUTURE')
      for (const bad of [
        { amount: 0 },
        { amount: -5 },
        { amount: 1.005 },
        { method: 'finik' },
        { month: 'x' },
      ]) {
        expect((await pay(bad)).json().code).toBe('VALIDATION_ERROR')
      }
    })

    it("is for admins only, and an admin of one branch cannot take money for another branch's child", async () => {
      await board()
      member = { uid: 's1', role: 'specialist' }
      expect((await pay({ amount: 100 })).statusCode).toBe(403)
      member = { uid: 'admin2', role: 'org_admin', branchId: 'b2' }
      expect((await pay({ amount: 100 })).statusCode).toBe(404)
    })
  })

  describe('months paid before the system was used', () => {
    beforeEach(() => child('c1', plan(10000, 10, '2026-09')))
    const mark = (body: object) =>
      call('POST', '/orgs/o1/children/c1/payments/history', { method: 'cash', ...body })

    it('pays exactly the months chosen, not the oldest debt, dated the day each fell due', async () => {
      const res = await mark({ months: ['2026-10', '2026-11'] })

      expect(res.statusCode).toBe(201)
      expect(res.json().paid).toEqual([
        { month: '2026-10', amount: 10000, date: '2026-10-10' },
        { month: '2026-11', amount: 10000, date: '2026-11-10' },
      ])
      // September was not chosen: it stays a debt, although it is the oldest
      expect(store.get('organizations/o1/invoices/fee_c1_2026-09')).toMatchObject({
        status: 'pending',
        paidAmount: 0,
      })
      expect(store.get('organizations/o1/invoices/fee_c1_2026-10')).toMatchObject({
        status: 'paid',
      })
      const b = await board()
      // September (10 000) and December (10 000, due on the 10th) are still owed
      expect(row(b, 'c1').debt.total).toBe(20000)
    })

    it('makes the charges the plan calls for first, so a plan just moved back can be marked at once', async () => {
      expect(invoices()).toHaveLength(0)
      const res = await mark({ months: ['2026-09'] })
      expect(res.json().paid).toEqual([{ month: '2026-09', amount: 10000, date: '2026-09-10' }])
      expect(invoices()).toHaveLength(4)
    })

    it('records the real payment: who, how, when, and it counts as income in that month', async () => {
      await mark({ months: ['2026-10'], method: 'bank_transfer' })
      const entry = store.get(`organizations/o1/payments/${ledger()[0].split('/').pop()}`)
      expect(entry).toMatchObject({
        method: 'bank_transfer',
        date: '2026-10-10',
        recordedBy: 'admin1',
        childId: 'c1',
        amount: 10000,
      })
    })

    it('tells the parent nothing: an old payment is not news', async () => {
      await mark({ months: ['2026-09', '2026-10'] })
      expect(pushes.calls).toHaveLength(0)
    })

    it('is dated no later than today, even for a month whose day has not come yet', async () => {
      const res = await mark({ months: ['2026-12'] })
      // due on the 10th, but today is the 5th
      expect(res.json().paid).toEqual([{ month: '2026-12', amount: 10000, date: '2026-12-05' }])
    })

    it('does nothing twice: a month already paid is left, and says so', async () => {
      await mark({ months: ['2026-10'] })
      const again = await mark({ months: ['2026-10', '2026-11'] })
      expect(again.json().paid.map((p: { month: string }) => p.month)).toEqual(['2026-11'])
      expect(again.json().skipped).toEqual([{ month: '2026-10', reason: 'ALREADY_PAID' }])
      expect(ledger()).toHaveLength(2)
    })

    it('pays only what is left of a month paid in part', async () => {
      await board()
      await call('POST', '/orgs/o1/children/c1/payments', {
        month: '2026-09',
        method: 'cash',
        amount: 4000,
      })
      const res = await mark({ months: ['2026-09'] })
      expect(res.json().paid).toEqual([{ month: '2026-09', amount: 6000, date: '2026-09-10' }])
    })

    it('leaves out months before the plan began or still ahead, and months with no charge', async () => {
      await board()
      store.set('organizations/o1/invoices/fee_c1_2026-11', {
        ...(store.get('organizations/o1/invoices/fee_c1_2026-11') as object),
        status: 'canceled',
      })
      const res = await mark({ months: ['2026-08', '2027-01', '2026-11'] })
      expect(res.json().paid).toEqual([])
      expect(res.json().skipped).toEqual([
        { month: '2026-08', reason: 'OUT_OF_RANGE' },
        { month: '2026-11', reason: 'NO_CHARGE' },
        { month: '2027-01', reason: 'OUT_OF_RANGE' },
      ])
    })

    it('needs a plan on the child, a real child, real months, and an admin', async () => {
      child('c2')
      expect(
        (
          await call('POST', '/orgs/o1/children/c2/payments/history', {
            months: ['2026-10'],
            method: 'cash',
          })
        ).statusCode
      ).toBe(409)
      expect(
        (
          await call('POST', '/orgs/o1/children/nobody/payments/history', {
            months: ['2026-10'],
            method: 'cash',
          })
        ).statusCode
      ).toBe(404)
      expect((await mark({ months: [] })).statusCode).toBe(400)
      expect((await mark({ months: ['October'] })).statusCode).toBe(400)
      expect((await mark({ months: ['2026-10'], method: 'finik' })).statusCode).toBe(400)
      member = { uid: 's1', role: 'specialist', branchId: null }
      expect((await mark({ months: ['2026-10'] })).statusCode).toBe(403)
    })
  })

  describe('months written in from the old spreadsheet', () => {
    // a plan that only began this month, but the child has paid since September
    beforeEach(() => child('c1', plan(25000, 10, '2026-12')))
    const write = (entries: object[], extra: object = {}) =>
      call('POST', '/orgs/o1/children/c1/payments/history', { method: 'cash', entries, ...extra })

    it('records months that have no charge at all, each with its own amount, already paid', async () => {
      const res = await write([
        { month: '2026-09', amount: 20000 },
        { month: '2026-10', amount: 25000 },
        { month: '2026-11', amount: 25000 },
      ])

      expect(res.statusCode).toBe(201)
      expect(res.json().paid).toEqual([
        { month: '2026-09', amount: 20000, date: '2026-09-10' },
        { month: '2026-10', amount: 25000, date: '2026-10-10' },
        { month: '2026-11', amount: 25000, date: '2026-11-10' },
      ])
      expect(store.get('organizations/o1/invoices/fee_c1_2026-09')).toMatchObject({
        status: 'paid',
        amount: 20000,
        paidAmount: 20000,
        sourceType: 'monthly_tuition',
        periodStart: '2026-09-01',
        childId: 'c1',
        createdBy: 'admin1',
      })
      expect(ledger()).toHaveLength(3)
      // the written-in months are not debts: only this month's charge is owed
      const b = await board()
      expect(row(b, 'c1').debt.total).toBe(25000)
    })

    it('works for a child who has no plan at all', async () => {
      child('c2')
      const res = await call('POST', '/orgs/o1/children/c2/payments/history', {
        method: 'bank_transfer',
        entries: [{ month: '2026-10', amount: 18000 }],
      })
      expect(res.statusCode).toBe(201)
      expect(res.json().paid).toEqual([{ month: '2026-10', amount: 18000, date: '2026-10-10' }])
    })

    it('counts as income in the month it belongs to, with who recorded it', async () => {
      await write([{ month: '2026-10', amount: 25000 }], { method: 'card' })
      const entry = store.get(`organizations/o1/payments/${ledger()[0].split('/').pop()}`)
      expect(entry).toMatchObject({
        method: 'card',
        date: '2026-10-10',
        amount: 25000,
        recordedBy: 'admin1',
      })
    })

    it('does not touch a month that already has a charge: it says to tick that one', async () => {
      await board()
      invoice('fee_c1_2026-12', { amount: 25000 })
      const res = await write([{ month: '2026-12', amount: 25000 }])
      // this month is not a past month
      expect(res.json().skipped).toEqual([{ month: '2026-12', reason: 'OUT_OF_RANGE' }])

      child('c3', plan(25000, 10, '2026-10'))
      invoice('fee_c3_2026-10', { childId: 'c3', amount: 25000, periodStart: '2026-10-01' })
      const owed = await call('POST', '/orgs/o1/children/c3/payments/history', {
        method: 'cash',
        entries: [{ month: '2026-10', amount: 25000 }],
      })
      expect(owed.json().skipped).toEqual([{ month: '2026-10', reason: 'HAS_CHARGE' }])
      expect(store.get('organizations/o1/invoices/fee_c3_2026-10')).toMatchObject({
        status: 'pending',
      })
    })

    it('writes a month once, however many times it is sent', async () => {
      await write([{ month: '2026-10', amount: 25000 }])
      const again = await write([{ month: '2026-10', amount: 25000 }])
      expect(again.json().paid).toEqual([])
      expect(again.json().skipped).toEqual([{ month: '2026-10', reason: 'ALREADY_PAID' }])
      expect(ledger()).toHaveLength(1)
    })

    it('tells the parent nothing', async () => {
      await write([
        { month: '2026-09', amount: 20000 },
        { month: '2026-10', amount: 25000 },
      ])
      expect(pushes.calls).toHaveLength(0)
    })

    it('can mix written-in months with ticked charges in one go', async () => {
      child('c4', plan(10000, 10, '2026-10'))
      const res = await call('POST', '/orgs/o1/children/c4/payments/history', {
        method: 'cash',
        months: ['2026-10'],
        entries: [{ month: '2026-08', amount: 9000 }],
      })
      expect(
        res
          .json()
          .paid.map((p: { month: string }) => p.month)
          .sort()
      ).toEqual(['2026-08', '2026-10'])
    })

    it('refuses this month, the future, and years long gone; and checks the amounts', async () => {
      const res = await write([
        { month: '2026-12', amount: 25000 },
        { month: '2027-02', amount: 25000 },
        { month: '2010-05', amount: 25000 },
      ])
      expect(res.json().paid).toEqual([])
      expect(res.json().skipped.map((s: { reason: string }) => s.reason)).toEqual([
        'OUT_OF_RANGE',
        'OUT_OF_RANGE',
        'OUT_OF_RANGE',
      ])
      expect((await write([{ month: '2026-10', amount: 0 }])).statusCode).toBe(400)
      expect((await write([{ month: '2026-10', amount: -5 }])).statusCode).toBe(400)
      expect((await write([{ month: 'last', amount: 5 }])).statusCode).toBe(400)
      expect((await write([])).statusCode).toBe(400)
    })
  })

  describe('changing one month', () => {
    beforeEach(async () => {
      child('c1', plan())
      await board()
    })
    const adjust = (amount: number, id = 'fee_c1_2026-12') =>
      call('PATCH', `/orgs/o1/invoices/${id}/amount`, { amount, note: 'болел' })

    it('can ask for less, and for nothing: then the child is not charged this month', async () => {
      expect((await adjust(8000)).json().invoice.amount).toBe(8000)
      expect(row(await board(), 'c1')).toMatchObject({
        month: { charged: 8000 },
        debt: { total: 8000 },
      })

      await adjust(0)
      expect(row(await board(), 'c1')).toMatchObject({
        state: 'none',
        month: { charged: 0 },
        debt: { total: 0 },
      })
    })

    it('settles a month already paid in part when the amount comes down to what was paid', async () => {
      await call('POST', '/orgs/o1/children/c1/payments', {
        month: '2026-12',
        method: 'cash',
        amount: 4000,
      })
      expect((await adjust(4000)).json().invoice.status).toBe('paid')
      expect(row(await board(), 'c1').state).toBe('paid')
    })

    it('opens a paid month again when it is asked for more', async () => {
      await call('POST', '/orgs/o1/children/c1/payments', {
        month: '2026-12',
        method: 'cash',
        amount: 10000,
      })
      const res = await adjust(12000)
      expect(res.json().invoice.status).not.toBe('paid')
      expect(row(await board(), 'c1').debt.total).toBe(2000)
    })

    it('cannot go below what was already paid', async () => {
      await call('POST', '/orgs/o1/children/c1/payments', {
        month: '2026-12',
        method: 'cash',
        amount: 6000,
      })
      const res = await adjust(5000)
      expect(res.statusCode).toBe(400)
      expect(res.json()).toMatchObject({ code: 'BELOW_PAID', paid: 6000 })
    })

    it('keeps the amount of an invoice that has a Finik payment link', async () => {
      invoice('linked', {
        childId: 'c1',
        providerPaymentId: 'fin-1',
        periodStart: undefined,
        dueDate: '2026-12-20',
      })
      expect((await adjust(5000, 'linked')).json().code).toBe('HAS_FINIK_LINK')
    })

    it('leaves a canceled invoice and an unknown one alone, and is for admins only', async () => {
      invoice('c', { status: 'canceled' })
      expect((await adjust(5000, 'c')).json().code).toBe('NOT_ADJUSTABLE')
      expect((await adjust(5000, 'nope')).statusCode).toBe(404)
      expect(
        (await call('PATCH', '/orgs/o1/invoices/fee_c1_2026-12/amount', { amount: -1 })).json().code
      ).toBe('VALIDATION_ERROR')
      member = { uid: 's1', role: 'specialist' }
      expect((await adjust(5000)).statusCode).toBe(403)
    })

    it("goes into the invoice's history", async () => {
      await adjust(8000)
      const events = [...store.entries()].filter(([k]) =>
        k.startsWith('organizations/o1/invoices/fee_c1_2026-12/events/')
      )
      expect(events.map(([, e]) => e.note)).toContain('amount changed: болел')
    })
  })

  describe('the plan', () => {
    it('is set on the child, starting this month unless another is chosen', async () => {
      child('c1')
      const res = await call('PUT', '/orgs/o1/children/c1/fee', { amount: 32000, dueDay: 26 })
      expect(res.json().plan).toEqual({ amount: 32000, dueDay: 26, from: '2026-12' })
      expect(store.get('organizations/o1/children/c1')).toMatchObject({
        fee: { amount: 32000, dueDay: 26, from: '2026-12', updatedBy: 'admin1' },
      })
      expect(row(await board(), 'c1')).toMatchObject({
        plan: { amount: 32000, dueDay: 26 },
        state: 'pending',
      })
    })

    it('stops an old Finik plan, so the two never charge the same month', async () => {
      child('c1')
      store.set('organizations/o1/childBillingProfiles/old', {
        childId: 'c1',
        status: 'active',
        amount: 5000,
      })
      store.set('organizations/o1/childBillingProfiles/paused', {
        childId: 'c1',
        status: 'paused',
        amount: 5000,
      })
      await call('PUT', '/orgs/o1/children/c1/fee', { amount: 32000, dueDay: 26 })
      expect(store.get('organizations/o1/childBillingProfiles/old')?.status).toBe('canceled')
      expect(store.get('organizations/o1/childBillingProfiles/paused')?.status).toBe('canceled')
    })

    it('is taken over from the old per-child plan, once, starting where its next invoice was due', async () => {
      child('c1')
      store.set('organizations/o1/childBillingProfiles/old', {
        childId: 'c1',
        status: 'active',
        amount: 32000,
        dueDayOfMonth: 26,
        nextInvoiceDate: ts('2026-12-26T00:00:00Z'),
      })

      const first = await board()
      const again = await board()

      expect(row(first, 'c1')).toMatchObject({ plan: { amount: 32000, dueDay: 26 } })
      expect(store.get('organizations/o1/children/c1')).toMatchObject({
        fee: { amount: 32000, dueDay: 26, from: '2026-12' },
      })
      expect(store.get('organizations/o1/childBillingProfiles/old')?.status).toBe('canceled')
      // one charge for December, however often it is opened
      expect(row(again, 'c1').month.charged).toBe(32000)
      const charges = [...store.keys()].filter((k) =>
        /^organizations\/o1\/invoices\/[^/]+$/.test(k)
      )
      expect(charges).toHaveLength(1)
    })

    it('is not taken over when the child already has a plan of its own, and paused old plans stay as they are', async () => {
      child('c1', plan(5000, 5))
      child('c2')
      store.set('organizations/o1/childBillingProfiles/a', {
        childId: 'c1',
        status: 'active',
        amount: 32000,
        dueDayOfMonth: 26,
        nextInvoiceDate: ts('2026-12-26T00:00:00Z'),
      })
      store.set('organizations/o1/childBillingProfiles/b', {
        childId: 'c2',
        status: 'paused',
        amount: 9000,
        dueDayOfMonth: 1,
        nextInvoiceDate: ts('2026-12-01T00:00:00Z'),
      })

      const b = await board()

      expect(row(b, 'c1').plan).toMatchObject({ amount: 5000, dueDay: 5 })
      expect(row(b, 'c2').plan).toBeNull()
      expect(store.get('organizations/o1/childBillingProfiles/b')?.status).toBe('paused')
    })

    it('can be given to every child without one in a single step', async () => {
      child('c1', plan(5000, 5))
      child('c2')
      child('c3')
      child('c4', { branchId: 'b2' })

      const res = await call('PUT', '/orgs/o1/payments/fee', { amount: 12000, dueDay: 15 })

      expect(res.json()).toEqual({ ok: true, count: 3 })
      const b = await board()
      expect(row(b, 'c1').plan).toMatchObject({ amount: 5000, dueDay: 5 })
      expect(row(b, 'c2').plan).toMatchObject({ amount: 12000, dueDay: 15 })
      expect(row(b, 'c4').plan).toMatchObject({ amount: 12000, dueDay: 15 })
    })

    it('given to everyone, an admin of one branch only reaches that branch, and only admins may', async () => {
      child('c1', { branchId: 'b1' })
      child('c2', { branchId: 'b2' })
      member = { uid: 'a2', role: 'org_admin', branchId: 'b1' }

      const res = await call('PUT', '/orgs/o1/payments/fee', { amount: 12000, dueDay: 15 })

      expect(res.json().count).toBe(1)
      expect(store.get('organizations/o1/children/c2')?.fee).toBeUndefined()
      member = { uid: 's1', role: 'specialist', branchId: null }
      expect(
        (await call('PUT', '/orgs/o1/payments/fee', { amount: 1, dueDay: 1 })).statusCode
      ).toBe(403)
      member = { uid: 'admin1', role: 'org_admin', branchId: null }
      expect(
        (await call('PUT', '/orgs/o1/payments/fee', { amount: -5, dueDay: 1 })).statusCode
      ).toBe(400)
    })

    it('can be changed: next time the board is opened the new amount is used for months not yet charged', async () => {
      child('c1', plan(10000, 10, '2026-12'))
      await board()
      await call('PUT', '/orgs/o1/children/c1/fee', { amount: 12000, dueDay: 10, from: '2026-12' })
      // December was already charged at the old amount: it stays until adjusted
      expect(store.get('organizations/o1/invoices/fee_c1_2026-12')).toMatchObject({ amount: 10000 })
    })

    it('can be removed: what was charged stays, nothing new is charged', async () => {
      child('c1', plan(10000, 10, '2026-12'))
      await board()
      expect((await call('DELETE', '/orgs/o1/children/c1/fee')).statusCode).toBe(200)
      expect(row(await board('?month=2026-12'), 'c1')).toMatchObject({
        plan: null,
        debt: { total: 10000 },
      })
      expect(invoices()).toHaveLength(1)
    })

    it('is checked, needs a child, and is for admins only', async () => {
      child('c1')
      for (const bad of [
        { amount: 0, dueDay: 5 },
        { amount: 100, dueDay: 0 },
        { amount: 100, dueDay: 32 },
      ]) {
        expect((await call('PUT', '/orgs/o1/children/c1/fee', bad)).json().code).toBe(
          'VALIDATION_ERROR'
        )
      }
      expect(
        (await call('PUT', '/orgs/o1/children/nope/fee', { amount: 100, dueDay: 5 })).statusCode
      ).toBe(404)
      expect((await call('DELETE', '/orgs/o1/children/nope/fee')).statusCode).toBe(404)
      member = { uid: 's1', role: 'specialist' }
      expect(
        (await call('PUT', '/orgs/o1/children/c1/fee', { amount: 100, dueDay: 5 })).statusCode
      ).toBe(403)
    })
  })

  describe('a charge outside the plan', () => {
    const rid = (n = 1) => `req-${String(n).padStart(8, '0')}`

    it('is owed on the board next to the month, and paid like any month', async () => {
      child('c1', plan(10000, 10))
      await board()

      const res = await call('POST', '/orgs/o1/children/c1/charges', {
        requestId: rid(),
        amount: 2500,
        description: 'Экскурсия',
        dueDate: '2026-12-20',
      })

      expect(res.statusCode).toBe(201)
      const b = await board()
      expect(row(b, 'c1')).toMatchObject({
        month: { charged: 12500, paid: 0 },
        debt: { total: 12500 },
      })
      // the plan's charge is still the one a person can change
      expect(row(b, 'c1').month.invoiceId).toBe('fee_c1_2026-12')
      const paid = await call('POST', '/orgs/o1/children/c1/payments', {
        month: '2026-12',
        amount: 12500,
        method: 'cash',
      })
      expect(paid.statusCode).toBe(201)
      expect(row(await board(), 'c1').state).toBe('paid')
    })

    it('can be for a child with no plan, and is due today unless a day is chosen', async () => {
      child('c2')
      await call('POST', '/orgs/o1/children/c2/charges', {
        requestId: rid(2),
        amount: 700,
        description: 'Форма',
      })

      expect(store.get('organizations/o1/invoices/extra_' + rid(2))).toMatchObject({
        childId: 'c2',
        amount: 700,
        description: 'Форма',
        dueDate: '2026-12-05',
        status: 'pending',
        sourceType: 'manual',
      })
      expect(row(await board(), 'c2').debt.total).toBe(700)
    })

    it('can be marked as an entry fee, and an ordinary one is not', async () => {
      child('c2')
      await call('POST', '/orgs/o1/children/c2/charges', {
        requestId: rid(5),
        amount: 5000,
        description: 'Вступительный взнос',
        kind: 'entry_fee',
      })
      await call('POST', '/orgs/o1/children/c2/charges', {
        requestId: rid(6),
        amount: 700,
        description: 'Форма',
      })

      expect(store.get('organizations/o1/invoices/extra_' + rid(5))?.chargeKind).toBe('entry_fee')
      expect(store.get('organizations/o1/invoices/extra_' + rid(6))?.chargeKind).toBeNull()
      const bad = await call('POST', '/orgs/o1/children/c2/charges', {
        requestId: rid(7),
        amount: 1,
        description: 'x',
        kind: 'other',
      })
      expect(bad.statusCode).toBe(400)
    })

    it('is added once, however many times the same form is sent', async () => {
      child('c1')
      const send = () =>
        call('POST', '/orgs/o1/children/c1/charges', {
          requestId: rid(3),
          amount: 500,
          description: 'Поездка',
        })
      const results = await Promise.all([send(), send()])

      expect(results.map((r) => r.statusCode).sort()).toEqual([200, 201])
      expect(row(await board(), 'c1').debt.total).toBe(500)
    })

    it('may be deleted while nothing was paid on it, which the plan charge may not', async () => {
      child('c1', plan(10000, 10))
      await call('POST', '/orgs/o1/children/c1/charges', {
        requestId: rid(4),
        amount: 500,
        description: 'Поездка',
      })
      const gone = await call('DELETE', `/orgs/o1/invoices/extra_${rid(4)}`)
      expect(gone.statusCode).toBe(200)
      expect(row(await board(), 'c1').debt.total).toBe(10000)
    })

    it('is checked, needs a real child, stays in the branch of an admin of one, and is for admins only', async () => {
      child('c1', { branchId: 'b1' })
      const ok = { requestId: rid(5), amount: 100, description: 'x' }
      const post = (id: string, over: object = {}) =>
        call('POST', `/orgs/o1/children/${id}/charges`, { ...ok, ...over })

      expect((await post('c1', { amount: 0 })).statusCode).toBe(400)
      expect((await post('c1', { description: '  ' })).statusCode).toBe(400)
      expect((await post('c1', { requestId: 'x' })).statusCode).toBe(400)
      expect((await post('c1', { dueDate: '20-12-2026' })).statusCode).toBe(400)
      expect((await post('nobody')).statusCode).toBe(404)
      member = { uid: 'a2', role: 'org_admin', branchId: 'b2' }
      expect((await post('c1')).statusCode).toBe(404)
      member = { uid: 's1', role: 'specialist', branchId: null }
      expect((await post('c1')).statusCode).toBe(403)
    })
  })

  describe('deleting', () => {
    it('does not delete a charge the plan made: it would only be made again', async () => {
      child('c1', plan())
      await board()
      const res = await call('DELETE', '/orgs/o1/invoices/fee_c1_2026-12')
      expect(res.statusCode).toBe(409)
      expect(res.json().code).toBe('PLAN_CHARGE')
      expect(invoices()).toHaveLength(1)
    })
  })
})
