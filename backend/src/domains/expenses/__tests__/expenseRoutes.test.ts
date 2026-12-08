/**
 * Expenses and their categories, end to end: the real routes and rules over an in-memory
 * Firestore. Who is asking is set per test.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import Fastify from 'fastify'
import type { FastifyInstance } from 'fastify'
import { resetStore, store } from './fakeFirestore.js'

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

const PERIOD = 'from=2026-11-01&to=2026-11-30'
const expense = (over: Record<string, unknown> = {}) => ({
  amount: 12500,
  date: '2026-11-10',
  categoryId: 'rent',
  paymentMethod: 'bank_transfer',
  ...over,
})

describe('expenses', () => {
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
  const categories = async () =>
    (await call('GET', '/orgs/o1/expense-categories')).json().categories as Array<{
      id: string
      name: string
      archived: boolean
      kind: string
    }>
  const addExpense = async (over: Record<string, unknown> = {}) =>
    (await call('POST', '/orgs/o1/expenses', expense(over))).json().expense

  describe('categories', () => {
    it('start with the seventeen standard ones, opened the first time they are asked for', async () => {
      const list = await categories()
      expect(list).toHaveLength(17)
      expect(list[0].name).toBe('ФОТ (фонд оплаты труда)')
      expect(list.find((c) => c.id === 'capex')?.kind).toBe('capital')
    })

    it('are not given again once the organization has changed them', async () => {
      await categories()
      await call('PATCH', '/orgs/o1/expense-categories/rent', { name: 'Аренда помещения' })
      await call('PATCH', '/orgs/o1/expense-categories/gas', { archived: true })

      const list = await categories()

      expect(list).toHaveLength(17)
      expect(list.find((c) => c.id === 'rent')?.name).toBe('Аренда помещения')
      expect(list.find((c) => c.id === 'gas')?.archived).toBe(true)
    })

    it('can be added to, with a colour and a type', async () => {
      const res = await call('POST', '/orgs/o1/expense-categories', {
        name: 'Ремонт',
        color: '#112233',
        kind: 'capital',
      })

      expect(res.statusCode).toBe(201)
      expect(res.json().category).toMatchObject({
        name: 'Ремонт',
        color: '#112233',
        kind: 'capital',
        system: false,
        archived: false,
      })
      expect(await categories()).toHaveLength(18)
    })

    it('refuse a second category with the same name, but allow it once the first is archived', async () => {
      const first = await call('POST', '/orgs/o1/expense-categories', { name: 'Ремонт' })
      const clash = await call('POST', '/orgs/o1/expense-categories', { name: ' ремонт ' })
      expect(clash.statusCode).toBe(409)
      expect(clash.json().code).toBe('DUPLICATE_NAME')

      await call('PATCH', `/orgs/o1/expense-categories/${first.json().category.id}`, {
        archived: true,
      })
      const again = await call('POST', '/orgs/o1/expense-categories', { name: 'Ремонт' })
      expect(again.statusCode).toBe(201)
    })

    it('cannot be brought back from the archive under a name now taken', async () => {
      const first = await call('POST', '/orgs/o1/expense-categories', { name: 'Ремонт' })
      const id = first.json().category.id
      await call('PATCH', `/orgs/o1/expense-categories/${id}`, { archived: true })
      await call('POST', '/orgs/o1/expense-categories', { name: 'Ремонт' })

      const restore = await call('PATCH', `/orgs/o1/expense-categories/${id}`, { archived: false })

      expect(restore.statusCode).toBe(409)
    })

    it('keep their type once expenses are filed under them', async () => {
      await addExpense()

      const res = await call('PATCH', '/orgs/o1/expense-categories/rent', { kind: 'capital' })

      expect(res.statusCode).toBe(409)
      expect(res.json().code).toBe('CATEGORY_IN_USE')
    })

    it('can change type while nothing is filed under them', async () => {
      await categories()
      const res = await call('PATCH', '/orgs/o1/expense-categories/rent', { kind: 'capital' })
      expect(res.statusCode).toBe(200)
      expect(res.json().category.kind).toBe('capital')
    })

    it('are never deleted with history: a used one is refused, an unused custom one goes', async () => {
      await categories()
      const custom = (await call('POST', '/orgs/o1/expense-categories', { name: 'Ремонт' })).json()
        .category.id
      await addExpense({ categoryId: custom })

      const used = await call('DELETE', `/orgs/o1/expense-categories/${custom}`)
      expect(used.statusCode).toBe(409)
      expect(used.json().code).toBe('CATEGORY_IN_USE')

      const spare = (await call('POST', '/orgs/o1/expense-categories', { name: 'Лишняя' })).json()
        .category.id
      expect((await call('DELETE', `/orgs/o1/expense-categories/${spare}`)).statusCode).toBe(200)
    })

    it('cannot delete a standard category, only archive it', async () => {
      await categories()
      const res = await call('DELETE', '/orgs/o1/expense-categories/rent')
      expect(res.statusCode).toBe(409)
      expect(res.json().code).toBe('CATEGORY_IS_SYSTEM')
    })

    it('are managed by admins of the whole organization, not of one branch', async () => {
      member = { uid: 'admin2', role: 'org_admin', branchId: 'b1' }

      expect((await call('GET', '/orgs/o1/expense-categories')).statusCode).toBe(200)
      for (const res of [
        await call('POST', '/orgs/o1/expense-categories', { name: 'Ремонт' }),
        await call('PATCH', '/orgs/o1/expense-categories/rent', { name: 'Х' }),
        await call('DELETE', '/orgs/o1/expense-categories/rent'),
      ]) {
        expect(res.statusCode).toBe(403)
        expect(res.json().code).toBe('BRANCH_SCOPE')
      }
    })

    it('answer 404 for a category that does not exist', async () => {
      expect(
        (await call('PATCH', '/orgs/o1/expense-categories/nope', { name: 'Х' })).statusCode
      ).toBe(404)
      expect((await call('DELETE', '/orgs/o1/expense-categories/nope')).statusCode).toBe(404)
    })
  })

  describe('writing an expense down', () => {
    it('keeps the amount, date, category, method and who wrote it', async () => {
      const res = await call(
        'POST',
        '/orgs/o1/expenses',
        expense({ counterparty: 'ОсОО Свет', comment: 'Ноябрь', branchId: 'b1' })
      )

      expect(res.statusCode).toBe(201)
      expect(res.json().expense).toMatchObject({
        amount: 12500,
        currency: 'KGS',
        date: '2026-11-10',
        categoryId: 'rent',
        branchId: 'b1',
        paymentMethod: 'bank_transfer',
        counterparty: 'ОсОО Свет',
        comment: 'Ноябрь',
        receipt: null,
        createdBy: 'admin1',
      })
      expect(audit).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'expense.created', entityType: 'expense' })
      )
    })

    it('is for admins only', async () => {
      member = { uid: 's1', role: 'specialist' }
      expect((await call('POST', '/orgs/o1/expenses', expense())).statusCode).toBe(403)
      expect((await call('GET', `/orgs/o1/expenses?${PERIOD}`)).statusCode).toBe(403)
    })

    it.each([
      ['a zero amount', { amount: 0 }],
      ['a negative amount', { amount: -10 }],
      ['three decimals', { amount: 1.005 }],
      ['a made-up date', { date: '2026-02-31' }],
      ['an unknown payment method', { paymentMethod: 'barter' }],
      ['a field it should not have', { createdBy: 'someone-else' }],
    ])('is refused with %s', async (_label, over) => {
      const res = await call('POST', '/orgs/o1/expenses', expense(over))
      expect(res.statusCode).toBe(400)
      expect(res.json().code).toBe('VALIDATION_ERROR')
    })

    it('needs a category that exists and is not archived', async () => {
      const missing = await call('POST', '/orgs/o1/expenses', expense({ categoryId: 'nope' }))
      expect(missing.json().code).toBe('CATEGORY_NOT_FOUND')

      await call('PATCH', '/orgs/o1/expense-categories/rent', { archived: true })
      const archived = await call('POST', '/orgs/o1/expenses', expense())
      expect(archived.statusCode).toBe(400)
      expect(archived.json().code).toBe('CATEGORY_ARCHIVED')
    })

    it('needs a branch that exists', async () => {
      const res = await call('POST', '/orgs/o1/expenses', expense({ branchId: 'nope' }))
      expect(res.statusCode).toBe(400)
      expect(res.json().code).toBe('BRANCH_NOT_FOUND')
    })

    it("is filed under the admin's own branch, and never another", async () => {
      member = { uid: 'admin2', role: 'org_admin', branchId: 'b1' }

      const own = await call('POST', '/orgs/o1/expenses', expense())
      expect(own.json().expense.branchId).toBe('b1')

      const other = await call('POST', '/orgs/o1/expenses', expense({ branchId: 'b2' }))
      expect(other.statusCode).toBe(403)
      expect(other.json().code).toBe('BRANCH_SCOPE')
    })
  })

  describe('the list', () => {
    it('is the expenses of the period, newest first, with their total', async () => {
      await addExpense({ date: '2026-11-05', amount: 100.1 })
      await addExpense({ date: '2026-11-20', amount: 200.2 })
      await addExpense({ date: '2026-12-01', amount: 999 })
      await addExpense({ date: '2026-10-31', amount: 999 })

      const body = (await call('GET', `/orgs/o1/expenses?${PERIOD}`)).json()

      expect(body.expenses.map((e: { date: string }) => e.date)).toEqual([
        '2026-11-20',
        '2026-11-05',
      ])
      expect(body.total).toBe(300.3)
      expect(body.currency).toBe('KGS')
      expect(body.truncated).toBe(false)
    })

    it('says who entered each expense', async () => {
      store.set('users/admin1', { fullName: 'Айгуль Тестова' })
      await addExpense({ date: '2026-11-05' })

      const body = (await call('GET', `/orgs/o1/expenses?${PERIOD}`)).json()

      expect(body.authors).toEqual({ admin1: 'Айгуль Тестова' })
    })

    it('leaves the name empty when the author has no profile', async () => {
      await addExpense({ date: '2026-11-05' })

      const body = (await call('GET', `/orgs/o1/expenses?${PERIOD}`)).json()

      expect(body.authors).toEqual({ admin1: '' })
    })

    it('can be narrowed by branch, category and payment method', async () => {
      await addExpense({ branchId: 'b1' })
      await addExpense({ branchId: 'b2', categoryId: 'water', paymentMethod: 'cash' })

      const ids = async (q: string) =>
        (await call('GET', `/orgs/o1/expenses?${PERIOD}&${q}`)).json().expenses.length

      expect(await ids('branchId=b1')).toBe(1)
      expect(await ids('categoryId=water')).toBe(1)
      expect(await ids('paymentMethod=cash')).toBe(1)
      expect(await ids('branchId=b1&paymentMethod=cash')).toBe(0)
    })

    it('shows an admin of one branch only that branch, whatever they ask for', async () => {
      await addExpense({ branchId: 'b1' })
      await addExpense({ branchId: 'b2' })
      await addExpense()
      member = { uid: 'admin2', role: 'org_admin', branchId: 'b1' }

      const body = (await call('GET', `/orgs/o1/expenses?${PERIOD}&branchId=b2`)).json()

      expect(body.expenses).toHaveLength(1)
      expect(body.expenses[0].branchId).toBe('b1')
    })

    it('asks for a proper period and a known payment method', async () => {
      const bad = await call('GET', '/orgs/o1/expenses?from=2026-11-30&to=2026-11-01')
      expect(bad.statusCode).toBe(400)
      expect(bad.json().code).toBe('INVALID_PERIOD')
      expect((await call('GET', '/orgs/o1/expenses')).statusCode).toBe(400)

      const method = await call('GET', `/orgs/o1/expenses?${PERIOD}&paymentMethod=barter`)
      expect(method.json().code).toBe('INVALID_PAYMENT_METHOD')
    })
  })

  describe('correcting and removing', () => {
    it('changes only what was sent, and says who and what changed', async () => {
      const created = await addExpense({ comment: 'старый' })

      const res = await call('PATCH', `/orgs/o1/expenses/${created.id}`, {
        amount: 13000,
        comment: 'новый',
      })

      expect(res.statusCode).toBe(200)
      expect(res.json().expense).toMatchObject({
        amount: 13000,
        comment: 'новый',
        date: '2026-11-10',
        categoryId: 'rent',
      })
      expect(audit).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'expense.updated',
          before: expect.objectContaining({ amount: 12500 }),
        })
      )
    })

    it('can clear the comment and the counterparty', async () => {
      const created = await addExpense({ comment: 'x', counterparty: 'y' })
      const res = await call('PATCH', `/orgs/o1/expenses/${created.id}`, {
        comment: '',
        counterparty: null,
      })
      expect(res.json().expense).toMatchObject({ comment: null, counterparty: null })
    })

    it('stays in its category after that category is archived, but cannot move into an archived one', async () => {
      const created = await addExpense()
      await call('PATCH', '/orgs/o1/expense-categories/rent', { archived: true })
      await call('PATCH', '/orgs/o1/expense-categories/water', { archived: true })

      const keep = await call('PATCH', `/orgs/o1/expenses/${created.id}`, {
        categoryId: 'rent',
        comment: 'ok',
      })
      expect(keep.statusCode).toBe(200)

      const move = await call('PATCH', `/orgs/o1/expenses/${created.id}`, { categoryId: 'water' })
      expect(move.statusCode).toBe(400)
      expect(move.json().code).toBe('CATEGORY_ARCHIVED')
    })

    it('is refused when nothing is sent, and 404 when it does not exist', async () => {
      const created = await addExpense()
      expect((await call('PATCH', `/orgs/o1/expenses/${created.id}`, {})).statusCode).toBe(400)
      expect((await call('PATCH', '/orgs/o1/expenses/nope', { comment: 'x' })).statusCode).toBe(404)
      expect((await call('DELETE', '/orgs/o1/expenses/nope')).statusCode).toBe(404)
    })

    it('is deleted, with a note of what was deleted', async () => {
      const created = await addExpense()

      expect((await call('DELETE', `/orgs/o1/expenses/${created.id}`)).statusCode).toBe(200)

      expect((await call('GET', `/orgs/o1/expenses?${PERIOD}`)).json().expenses).toHaveLength(0)
      expect(audit).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'expense.deleted',
          before: expect.objectContaining({ amount: 12500 }),
        })
      )
    })

    it("hides another branch's expense from a branch admin, and keeps them in their branch", async () => {
      const other = await addExpense({ branchId: 'b2' })
      member = { uid: 'admin2', role: 'org_admin', branchId: 'b1' }

      expect(
        (await call('PATCH', `/orgs/o1/expenses/${other.id}`, { comment: 'x' })).statusCode
      ).toBe(404)
      expect((await call('DELETE', `/orgs/o1/expenses/${other.id}`)).statusCode).toBe(404)

      const own = await addExpense()
      const move = await call('PATCH', `/orgs/o1/expenses/${own.id}`, { branchId: 'b2' })
      expect(move.statusCode).toBe(403)
      const whole = await call('PATCH', `/orgs/o1/expenses/${own.id}`, { branchId: null })
      expect(whole.statusCode).toBe(403)
    })
  })
})
