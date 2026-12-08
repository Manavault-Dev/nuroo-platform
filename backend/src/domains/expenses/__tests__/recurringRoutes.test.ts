/**
 * Regular payments end to end: creating them, seeing what is due, marking one paid (which
 * records an expense and moves the date on a month), skipping, pausing — over an in-memory
 * Firestore. "Today" is the real day; dates in the tests are counted from it.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import Fastify from 'fastify'
import type { FastifyInstance } from 'fastify'
import { resetStore, store } from './fakeFirestore.js'
import { todayInOrgTime } from '../../payments/invoiceReport.js'
import { addDays, nextDueAfter } from '../recurrence.js'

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

vi.mock('../../../infrastructure/database/firebase.js', async () => {
  const { fakeFirestore, fakeBucket } = await import('./fakeFirestore.js')
  return { getFirestore: () => fakeFirestore, getStorageBucket: async () => fakeBucket }
})

const audit = vi.fn()
vi.mock('../../../infrastructure/audit/audit.js', () => ({ writeAudit: (o: unknown) => audit(o) }))

async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({ logger: false })
  const { expensesDomain } = await import('../index.js')
  await app.register(expensesDomain)
  await app.ready()
  return app
}

const today = todayInOrgTime()
const payment = (over: Record<string, unknown> = {}) => ({
  title: 'Аренда офиса',
  amount: 120000,
  categoryId: 'rent',
  paymentMethod: 'bank_transfer',
  counterparty: 'ОсОО Недвижимость',
  firstDueDate: addDays(today, 10),
  ...over,
})

describe('regular payments', () => {
  let app: FastifyInstance
  beforeEach(async () => {
    resetStore()
    audit.mockClear()
    member = { uid: 'admin1', role: 'org_admin', branchId: null }
    store.set('organizations/o1/branches/b1', { name: 'Центральный' })
    store.set('organizations/o1/branches/b2', { name: 'Южный' })
    app = await buildApp()
  })
  afterEach(async () => {
    await app.close()
  })

  const call = (method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, payload?: unknown) =>
    app.inject({ method, url, payload: payload as object | undefined })
  const create = async (over: Record<string, unknown> = {}) =>
    (await call('POST', '/orgs/o1/recurring-expenses', payment(over))).json().payment
  const list = async () => (await call('GET', '/orgs/o1/recurring-expenses')).json().payments
  const pay = (id: string, body: Record<string, unknown>) =>
    call('POST', `/orgs/o1/recurring-expenses/${id}/pay`, body)
  const expenses = () =>
    [...store.entries()].filter(([p]) => p.startsWith('organizations/o1/expenses/'))

  describe('creating', () => {
    it('keeps what is paid, how much and the next date, and is planned while ahead', async () => {
      const res = await call('POST', '/orgs/o1/recurring-expenses', payment())

      expect(res.statusCode).toBe(201)
      expect(res.json().payment).toMatchObject({
        title: 'Аренда офиса',
        amount: 120000,
        currency: 'KGS',
        categoryId: 'rent',
        nextDueDate: addDays(today, 10),
        remindDaysBefore: 3,
        active: true,
        status: 'planned',
        daysUntilDue: 10,
        lastPaidFor: null,
        createdBy: 'admin1',
      })
      expect(audit).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'expense.recurring_created' })
      )
    })

    it('is overdue at once when its first date has already passed', async () => {
      const made = await create({ firstDueDate: addDays(today, -4) })
      expect(made).toMatchObject({ status: 'overdue', daysUntilDue: -4 })
    })

    it.each([
      ['a zero amount', { amount: 0 }],
      ['a made-up date', { firstDueDate: '2026-02-30' }],
      ['thirty-one days of reminder', { remindDaysBefore: 31 }],
      ['a fractional reminder', { remindDaysBefore: 1.5 }],
      ['an unknown method', { paymentMethod: 'barter' }],
      ['a field it should not have', { lastPaidFor: '2026-01-01' }],
    ])('is refused with %s', async (_label, over) => {
      const res = await call('POST', '/orgs/o1/recurring-expenses', payment(over))
      expect(res.statusCode).toBe(400)
      expect(res.json().code).toBe('VALIDATION_ERROR')
    })

    it('needs a category that exists and is not archived, and a branch that exists', async () => {
      expect(
        (await call('POST', '/orgs/o1/recurring-expenses', payment({ categoryId: 'nope' }))).json()
          .code
      ).toBe('CATEGORY_NOT_FOUND')
      expect(
        (await call('POST', '/orgs/o1/recurring-expenses', payment({ branchId: 'nope' }))).json()
          .code
      ).toBe('BRANCH_NOT_FOUND')
    })

    it('is for admins only; an admin of one branch can only create for that branch', async () => {
      member = { uid: 's1', role: 'specialist' }
      expect((await call('POST', '/orgs/o1/recurring-expenses', payment())).statusCode).toBe(403)

      member = { uid: 'admin2', role: 'org_admin', branchId: 'b1' }
      expect((await create()).branchId).toBe('b1')
      const other = await call('POST', '/orgs/o1/recurring-expenses', payment({ branchId: 'b2' }))
      expect(other.statusCode).toBe(403)
      expect(other.json().code).toBe('BRANCH_SCOPE')
    })
  })

  describe('the list', () => {
    it('puts the soonest first and paused ones last, each with its state', async () => {
      const late = await create({ title: 'Поздно', firstDueDate: addDays(today, 20) })
      await create({ title: 'Просрочено', firstDueDate: addDays(today, -2) })
      await create({ title: 'Скоро', firstDueDate: addDays(today, 2) })
      await call('PATCH', `/orgs/o1/recurring-expenses/${late.id}`, { active: false })

      const body = (await call('GET', '/orgs/o1/recurring-expenses')).json()

      expect(body.today).toBe(today)
      expect(body.payments.map((p: { title: string }) => p.title)).toEqual([
        'Просрочено',
        'Скоро',
        'Поздно',
      ])
      expect(body.payments.map((p: { status: string }) => p.status)).toEqual([
        'overdue',
        'planned',
        'planned',
      ])
    })

    it('shows an admin of one branch only that branch', async () => {
      await create({ branchId: 'b1' })
      await create({ branchId: 'b2' })
      member = { uid: 'admin2', role: 'org_admin', branchId: 'b1' }
      const mine = await list()
      expect(mine).toHaveLength(1)
      expect(mine[0].branchId).toBe('b1')
    })
  })

  describe('marking a payment paid', () => {
    it('records an expense with the usual amount, and moves the date on a month', async () => {
      const made = await create({ firstDueDate: addDays(today, 0) })

      const res = await pay(made.id, { dueDate: made.nextDueDate })

      expect(res.statusCode).toBe(201)
      const [[, expense]] = expenses()
      expect(expense).toMatchObject({
        amount: 120000,
        date: today,
        categoryId: 'rent',
        paymentMethod: 'bank_transfer',
        counterparty: 'ОсОО Недвижимость',
        recurringId: made.id,
        recurringDue: made.nextDueDate,
        createdBy: 'admin1',
      })
      expect(res.json().payment.lastPaidFor).toBe(made.nextDueDate)
      expect(res.json().payment.nextDueDate > made.nextDueDate).toBe(true)
      expect(audit).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'expense.recurring_paid' })
      )
    })

    it('takes the amount, day, method and note it was really paid with', async () => {
      const made = await create()

      await pay(made.id, {
        dueDate: made.nextDueDate,
        amount: 118500.5,
        date: addDays(today, -1),
        paymentMethod: 'cash',
        comment: 'со скидкой',
      })

      const [[, expense]] = expenses()
      expect(expense).toMatchObject({
        amount: 118500.5,
        date: addDays(today, -1),
        paymentMethod: 'cash',
        comment: 'со скидкой',
      })
    })

    it('is shown as paid until the next one is near, and the next one is a month on', async () => {
      const made = await create({ firstDueDate: addDays(today, 1) })

      const paid = (await pay(made.id, { dueDate: made.nextDueDate })).json().payment

      expect(paid.status).toBe('paid')
      expect(paid.nextDueDate).toBe(
        nextDueAfter(made.nextDueDate, Number(made.nextDueDate.slice(8)))
      )
    })

    it('keeps the 31st through short months: Jan 31, Feb 28, Mar 31', async () => {
      const made = await create({ firstDueDate: '2026-01-31' })

      const feb = (await pay(made.id, { dueDate: '2026-01-31' })).json().payment
      expect(feb.nextDueDate).toBe('2026-02-28')
      expect(feb.dayOfMonth).toBe(31)

      const mar = (await pay(made.id, { dueDate: '2026-02-28' })).json().payment
      expect(mar.nextDueDate).toBe('2026-03-31')
      expect(expenses()).toHaveLength(2)
    })

    it('cannot pay the same payment twice, one click after another or both at once', async () => {
      const made = await create({ firstDueDate: addDays(today, 1) })

      const second = await pay(made.id, { dueDate: made.nextDueDate })
      const again = await pay(made.id, { dueDate: made.nextDueDate })

      expect(second.statusCode).toBe(201)
      expect(again.statusCode).toBe(409)
      expect(again.json().code).toBe('ALREADY_HANDLED')

      const next = second.json().payment.nextDueDate
      const both = await Promise.all([
        pay(made.id, { dueDate: next }),
        pay(made.id, { dueDate: next }),
      ])
      expect(both.map((r) => r.statusCode).sort()).toEqual([201, 409])
      expect(expenses()).toHaveLength(2)
    })

    it('is refused for a paused payment, and when its category has been archived', async () => {
      const made = await create()
      await call('PATCH', `/orgs/o1/recurring-expenses/${made.id}`, { active: false })
      expect((await pay(made.id, { dueDate: made.nextDueDate })).json().code).toBe(
        'RECURRING_PAUSED'
      )

      await call('PATCH', `/orgs/o1/recurring-expenses/${made.id}`, { active: true })
      await call('PATCH', '/orgs/o1/expense-categories/rent', { archived: true })
      const res = await pay(made.id, { dueDate: made.nextDueDate })
      expect(res.statusCode).toBe(400)
      expect(res.json().code).toBe('CATEGORY_ARCHIVED')
      expect(expenses()).toHaveLength(0)
    })

    it('does not exist for a branch admin when it belongs to another branch', async () => {
      const made = await create({ branchId: 'b2' })
      member = { uid: 'admin2', role: 'org_admin', branchId: 'b1' }
      expect((await pay(made.id, { dueDate: made.nextDueDate })).statusCode).toBe(404)
      expect((await pay('nope', { dueDate: today })).statusCode).toBe(404)
    })

    it('leaves a payment of a branch in that branch', async () => {
      const made = await create({ branchId: 'b1' })
      await pay(made.id, { dueDate: made.nextDueDate })
      const [[, expense]] = expenses()
      expect(expense.branchId).toBe('b1')
    })
  })

  describe('skipping', () => {
    it('moves on without an expense, and not twice for the same month', async () => {
      const made = await create({ firstDueDate: '2026-01-15' })

      const res = await call('POST', `/orgs/o1/recurring-expenses/${made.id}/skip`, {
        dueDate: '2026-01-15',
      })

      expect(res.statusCode).toBe(200)
      expect(res.json().payment.nextDueDate).toBe('2026-02-15')
      expect(res.json().payment.lastPaidFor).toBeNull()
      expect(expenses()).toHaveLength(0)

      const again = await call('POST', `/orgs/o1/recurring-expenses/${made.id}/skip`, {
        dueDate: '2026-01-15',
      })
      expect(again.statusCode).toBe(409)
    })
  })

  describe('changing and deleting', () => {
    it('moves the next payment and the day of the month the later ones follow', async () => {
      const made = await create({ firstDueDate: '2026-01-31' })

      const res = await call('PATCH', `/orgs/o1/recurring-expenses/${made.id}`, {
        nextDueDate: '2026-03-10',
        amount: 125000,
        title: '',
      })

      expect(res.json().payment).toMatchObject({
        nextDueDate: '2026-03-10',
        dayOfMonth: 10,
        amount: 125000,
        title: null,
      })
      const next = (await pay(made.id, { dueDate: '2026-03-10' })).json().payment
      expect(next.nextDueDate).toBe('2026-04-10')
    })

    it('can be paused and started again, and refuses an empty change', async () => {
      const made = await create()
      expect(
        (await call('PATCH', `/orgs/o1/recurring-expenses/${made.id}`, { active: false })).json()
          .payment.active
      ).toBe(false)
      expect((await call('PATCH', `/orgs/o1/recurring-expenses/${made.id}`, {})).statusCode).toBe(
        400
      )
      expect(
        (await call('PATCH', '/orgs/o1/recurring-expenses/nope', { active: true })).statusCode
      ).toBe(404)
    })

    it('is deleted without taking away the expenses it already made', async () => {
      const made = await create({ firstDueDate: addDays(today, 1) })
      await pay(made.id, { dueDate: made.nextDueDate })

      expect((await call('DELETE', `/orgs/o1/recurring-expenses/${made.id}`)).statusCode).toBe(200)

      expect(await list()).toHaveLength(0)
      expect(expenses()).toHaveLength(1)
      expect((await call('DELETE', `/orgs/o1/recurring-expenses/${made.id}`)).statusCode).toBe(404)
    })

    it('tells in the expense list which regular payment made an expense', async () => {
      const made = await create({ firstDueDate: addDays(today, 1) })
      await pay(made.id, { dueDate: made.nextDueDate })
      const from = addDays(today, -30)
      const to = addDays(today, 30)

      const body = (await call('GET', `/orgs/o1/expenses?from=${from}&to=${to}`)).json()

      expect(body.expenses[0].recurringId).toBe(made.id)
    })
  })
})
