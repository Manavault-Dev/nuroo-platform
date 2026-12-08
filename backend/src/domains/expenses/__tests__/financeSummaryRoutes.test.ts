/**
 * The "Итоги" report end to end: real routes, the real invoice loading and the real rules
 * over an in-memory Firestore. Income comes from paid invoices, expenses from the expense
 * list; the same numbers feed the screen and both files.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import Fastify from 'fastify'
import type { FastifyInstance } from 'fastify'
import { read, utils } from 'xlsx'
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

vi.mock('../../../infrastructure/audit/audit.js', () => ({ writeAudit: vi.fn() }))

async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({ logger: false })
  const { expensesDomain } = await import('../index.js')
  await app.register(expensesDomain)
  await app.ready()
  return app
}

const ts = (iso: string) => ({ toDate: () => new Date(iso) })
let n = 0
function invoice(over: Record<string, unknown> = {}) {
  store.set(`organizations/o1/invoices/inv${++n}`, {
    orgId: 'o1',
    parentId: 'p1',
    childId: 'c1',
    amount: 5000,
    currency: 'KGS',
    description: 'Ноябрь',
    dueDate: '2026-11-10',
    status: 'paid',
    createdBy: 'system',
    createdAt: ts('2026-11-01T06:00:00Z'),
    updatedAt: ts('2026-11-01T06:00:00Z'),
    paidAt: ts('2026-11-05T06:00:00Z'),
    ...over,
  })
}
function expense(over: Record<string, unknown> = {}) {
  store.set(`organizations/o1/expenses/ex${++n}`, {
    amount: 1000,
    currency: 'KGS',
    date: '2026-11-10',
    categoryId: 'rent',
    branchId: null,
    paymentMethod: 'cash',
    counterparty: null,
    comment: null,
    receipt: null,
    createdBy: 'admin1',
    createdAt: new Date('2026-11-10T06:00:00Z'),
    updatedAt: new Date('2026-11-10T06:00:00Z'),
    ...over,
  })
}

const NOV = 'from=2026-11-01&to=2026-11-30'

describe('finance summary and export', () => {
  let app: FastifyInstance
  beforeEach(async () => {
    resetStore()
    n = 0
    member = { uid: 'admin1', role: 'org_admin', branchId: null }
    store.set('organizations/o1/branches/b1', { name: 'Центральный' })
    store.set('organizations/o1/branches/b2', { name: 'Южный' })
    store.set('users/admin1', { name: 'Админ Админов' })
    app = await buildApp()
  })
  afterEach(async () => {
    await app.close()
  })

  const get = (url: string) => app.inject({ method: 'GET', url })

  describe('summary', () => {
    beforeEach(() => {
      invoice({ amount: 10000 }) // paid 5 Nov
      invoice({
        amount: 8000,
        dueDate: '2026-10-10',
        paidAt: ts('2026-10-12T06:00:00Z'),
      }) // paid in the month before
      invoice({ status: 'pending', paidAt: undefined, amount: 999 }) // not money yet
      expense({ amount: 3000, categoryId: 'rent' })
      expense({ amount: 1000, categoryId: 'food', date: '2026-11-20' })
      expense({ amount: 4000, categoryId: 'capex', date: '2026-11-25' })
      expense({ amount: 2000, categoryId: 'rent', date: '2026-10-12' })
    })

    it('puts income and expenses side by side, for the period and the one before', async () => {
      const body = (await get(`/orgs/o1/finance/summary?${NOV}`)).json()

      expect(body.currency).toBe('KGS')
      expect(body.summary.current).toMatchObject({
        from: '2026-11-01',
        to: '2026-11-30',
        income: { received: 10000, refunded: 0, net: 10000 },
        expenses: { total: 8000, operating: 4000, capital: 4000, count: 3 },
        operatingProfit: 6000,
        netCashFlow: 2000,
      })
      expect(body.summary.previous).toMatchObject({
        from: '2026-10-02',
        to: '2026-10-31',
        income: { net: 8000 },
        expenses: { total: 2000 },
      })
      expect(body.summary.change.income).toEqual({ amount: 2000, percent: 25 })
    })

    it('lists categories biggest first with their share, and a row for the month', async () => {
      const { summary } = (await get(`/orgs/o1/finance/summary?${NOV}`)).json()

      expect(summary.byCategory.map((c: { categoryId: string }) => c.categoryId)).toEqual([
        'capex',
        'rent',
        'food',
      ])
      expect(summary.byCategory[0]).toMatchObject({ share: 50, kind: 'capital' })
      expect(summary.byMonth).toHaveLength(1)
      expect(summary.byMonth[0]).toMatchObject({ month: '2026-11', income: 10000 })
    })

    it("narrows to one branch: its invoices and its expenses, not the whole organization's", async () => {
      invoice({ amount: 700, branchId: 'b1' })
      expense({ amount: 50, branchId: 'b1' })

      const { summary } = (await get(`/orgs/o1/finance/summary?${NOV}&branchId=b1`)).json()

      expect(summary.current.income.net).toBe(700)
      expect(summary.current.expenses.total).toBe(50)
    })

    it('shows an admin of one branch only that branch, whatever is asked', async () => {
      invoice({ amount: 700, branchId: 'b1' })
      expense({ amount: 50, branchId: 'b1' })
      member = { uid: 'admin2', role: 'org_admin', branchId: 'b1' }

      const { summary } = (await get(`/orgs/o1/finance/summary?${NOV}&branchId=b2`)).json()

      expect(summary.current.income.net).toBe(700)
      expect(summary.current.expenses.total).toBe(50)
    })

    it('is for admins only, and asks for a real period', async () => {
      expect(
        (await get(`/orgs/o1/finance/summary?from=2026-11-30&to=2026-11-01`)).json().code
      ).toBe('INVALID_PERIOD')
      expect((await get('/orgs/o1/finance/summary')).statusCode).toBe(400)
      member = { uid: 's1', role: 'specialist' }
      expect((await get(`/orgs/o1/finance/summary?${NOV}`)).statusCode).toBe(403)
    })

    it('answers an organization with nothing in it with zeros, not an error', async () => {
      resetStore()
      const { summary } = (await get(`/orgs/o1/finance/summary?${NOV}`)).json()
      expect(summary.current.income.net).toBe(0)
      expect(summary.current.expenses.total).toBe(0)
      expect(summary.change.income.percent).toBeNull()
      expect(summary.byCategory).toEqual([])
    })
  })

  describe('export', () => {
    beforeEach(() => {
      invoice({ amount: 10000 })
      expense({
        amount: 12500.5,
        categoryId: 'rent',
        counterparty: 'ОсОО «Недвижимость»',
        comment: 'Аренда; ноябрь',
        branchId: 'b1',
        paymentMethod: 'bank_transfer',
        receipt: { name: 'akt.pdf', contentType: 'application/pdf', bytes: 10 },
      })
      expense({ amount: 300, categoryId: 'food', date: '2026-11-02', comment: '=HYPERLINK("x")' })
      expense({ amount: 99, categoryId: 'rent', date: '2026-12-02' })
    })

    const csvLines = (body: string) => body.slice(1).split('\r\n').filter(Boolean)

    it('sends a .csv Excel can open, named for the period', async () => {
      const res = await get(`/orgs/o1/expenses/export?${NOV}`)

      expect(res.statusCode).toBe(200)
      expect(res.headers['content-type']).toBe('text/csv; charset=utf-8')
      expect(res.headers['content-disposition']).toBe(
        'attachment; filename="nuroo-expenses_2026-11-01_2026-11-30.csv"'
      )
      expect(res.headers['cache-control']).toBe('no-store')
      expect(res.body.charCodeAt(0)).toBe(0xfeff)
    })

    it("lists the period's expenses by date, with names instead of ids, amounts as the sheet reads them", async () => {
      const lines = csvLines((await get(`/orgs/o1/expenses/export?${NOV}`)).body)

      expect(lines).toHaveLength(3) // header and two rows; December is not in it
      const first = lines[1].split(';')
      expect(first.slice(0, 5)).toEqual(['02.11.2026', 'Продукты', 'Операционный', '300,00', 'KGS'])
      expect(lines[2]).toContain('12500,50')
      expect(lines[2]).toContain('Банковский перевод')
      expect(lines[2]).toContain('Центральный')
      expect(lines[2]).toContain('Админ Админов')
      expect(lines[2]).toContain('"Аренда; ноябрь"')
      // the receipt flag and the author close the row (the comment above has a ; inside quotes)
      expect(lines[2].endsWith(';Да;Админ Админов')).toBe(true)
      expect(lines[1].endsWith(';Нет;Админ Админов')).toBe(true)
    })

    it('keeps a comment that looks like a formula from running when the file is opened', async () => {
      const lines = csvLines((await get(`/orgs/o1/expenses/export?${NOV}`)).body)
      expect(lines[1]).toContain(`"'=HYPERLINK(""x"")"`)
    })

    it('can be in English, and narrowed by category and branch', async () => {
      const en = csvLines((await get(`/orgs/o1/expenses/export?${NOV}&lang=en`)).body)
      expect(en[0].startsWith('Date;Category;Expense type;Amount')).toBe(true)
      expect(en[2]).toContain('12500.50')

      const food = csvLines((await get(`/orgs/o1/expenses/export?${NOV}&categoryId=food`)).body)
      expect(food).toHaveLength(2)
      const branch = csvLines((await get(`/orgs/o1/expenses/export?${NOV}&branchId=b1`)).body)
      expect(branch).toHaveLength(2)
    })

    it('makes a workbook with the list, the categories, the months and the two statements', async () => {
      const res = await app.inject({
        method: 'GET',
        url: `/orgs/o1/expenses/export?${NOV}&format=xlsx`,
      })

      expect(res.statusCode).toBe(200)
      expect(res.headers['content-type']).toBe(
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      )
      expect(res.headers['content-disposition']).toBe(
        'attachment; filename="nuroo-expenses_2026-11-01_2026-11-30.xlsx"'
      )
      const book = read(res.rawPayload, { type: 'buffer' })
      expect(book.SheetNames).toEqual(['Расходы', 'По категориям', 'По месяцам', 'Итоги', 'Оплаты'])

      const rows = utils.sheet_to_json<Record<string, unknown>>(book.Sheets['Расходы'])
      expect(rows).toHaveLength(2)
      expect(rows[1]['Сумма']).toBe(12500.5) // a number, so the sheet can add it up

      const categories = utils.sheet_to_json<Record<string, unknown>>(book.Sheets['По категориям'])
      expect(categories.map((c) => [c['Категория'], c['Сумма']])).toEqual([
        ['Аренда', 12500.5],
        ['Продукты', 300],
      ])
    })

    it('puts the same totals in the workbook as on the screen', async () => {
      const res = await app.inject({
        method: 'GET',
        url: `/orgs/o1/expenses/export?${NOV}&format=xlsx`,
      })
      const book = read(res.rawPayload, { type: 'buffer' })
      const totals = utils.sheet_to_json<unknown[]>(book.Sheets['Итоги'], { header: 1 })
      const cell = (label: string) => totals.find((r) => Array.isArray(r) && r[0] === label)

      expect(cell('Выручка за вычетом возвратов')?.[1]).toBe(10000)
      expect(cell('Операционные расходы')?.[1]).toBe(-12800.5)
      expect(cell('Операционная прибыль')?.[1]).toBe(-2800.5)
      expect(cell('Чистый денежный поток')?.[1]).toBe(-2800.5)

      const { summary } = (await get(`/orgs/o1/finance/summary?${NOV}`)).json()
      expect(summary.current.operatingProfit).toBe(-2800.5)
    })

    it('refuses an unknown format, a bad period and a non-admin', async () => {
      expect((await get(`/orgs/o1/expenses/export?${NOV}&format=pdf`)).json().code).toBe(
        'INVALID_FORMAT'
      )
      expect((await get('/orgs/o1/expenses/export?from=x&to=y')).json().code).toBe('INVALID_PERIOD')
      member = { uid: 's1', role: 'specialist' }
      expect((await get(`/orgs/o1/expenses/export?${NOV}`)).statusCode).toBe(403)
    })
  })

  describe('income from the payments ledger', () => {
    const pay = (id: string, over: Record<string, unknown> = {}) =>
      store.set(`organizations/o1/payments/${id}`, {
        invoiceId: 'i-x',
        childId: 'c1',
        parentId: '',
        amount: 1000,
        currency: 'KGS',
        method: 'cash',
        date: '2026-11-10',
        branchId: null,
        note: null,
        recordedBy: 'admin1',
        source: 'manual',
        transactionId: null,
        voided: false,
        voidedBy: null,
        voidReason: null,
        createdAt: new Date('2026-11-10T06:00:00Z'),
        ...over,
      })

    beforeEach(() => {
      store.set('organizations/o1/children/c1', { name: 'Айдана Бекова' })
      store.set('organizations/o1/children/c2', { name: 'Тимур Ахметов' })
    })

    it('counts cash and transfers with the Finik payments, and says how each came in', async () => {
      invoice({ amount: 10000 }) // an old invoice Finik paid on 5 Nov
      pay('p1', { amount: 4000, method: 'cash', date: '2026-11-03' })
      pay('p2', { amount: 6000, method: 'bank_transfer', date: '2026-11-20' })
      pay('p3', {
        amount: 2500,
        method: 'finik',
        source: 'provider',
        recordedBy: 'provider',
        date: '2026-11-21',
      })

      const { summary } = (await get(`/orgs/o1/finance/summary?${NOV}`)).json()

      expect(summary.current.income.received).toBe(22500)
      expect(summary.current.income.byMethod).toEqual({
        finik: 12500,
        cash: 4000,
        bank_transfer: 6000,
        card: 0,
        other: 0,
      })
    })

    it('leaves out a payment taken back, and puts the rest into profit and cash flow', async () => {
      pay('p1', { amount: 9000 })
      pay('p2', { amount: 4000, voided: true })
      expense({ amount: 3000, categoryId: 'rent' })

      const { summary } = (await get(`/orgs/o1/finance/summary?${NOV}`)).json()

      expect(summary.current.income.received).toBe(9000)
      expect(summary.current.operatingProfit).toBe(6000)
    })

    it('is narrowed to a branch by the branch the payment was taken for', async () => {
      pay('p1', { amount: 700, branchId: 'b1' })
      pay('p2', { amount: 300, branchId: 'b2' })

      const one = (await get(`/orgs/o1/finance/summary?${NOV}&branchId=b1`)).json()
      expect(one.summary.current.income.received).toBe(700)

      member = { uid: 'admin2', role: 'org_admin', branchId: 'b2' }
      const scoped = (await get(`/orgs/o1/finance/summary?${NOV}&branchId=b1`)).json()
      expect(scoped.summary.current.income.received).toBe(300)
    })

    it('is compared with the period before like any other income', async () => {
      pay('p1', { amount: 8000, date: '2026-10-10' })
      pay('p2', { amount: 10000, date: '2026-11-10' })
      const { summary } = (await get(`/orgs/o1/finance/summary?${NOV}`)).json()
      expect(summary.change.income).toEqual({ amount: 2000, percent: 25 })
    })

    it("shows the lines by method in the workbook's summary, and every payment on its own sheet", async () => {
      pay('p1', { amount: 4000, method: 'cash', date: '2026-11-03', note: 'мама' })
      pay('p2', { amount: 6000, method: 'bank_transfer', date: '2026-11-20', childId: 'c2' })

      const res = await app.inject({
        method: 'GET',
        url: `/orgs/o1/expenses/export?${NOV}&format=xlsx`,
      })
      const book = read(res.rawPayload, { type: 'buffer' })

      const totals = utils.sheet_to_json<unknown[]>(book.Sheets['Итоги'], { header: 1 })
      const labels = totals.map((r) => (Array.isArray(r) ? String(r[0] ?? '').trim() : ''))
      expect(labels).toContain('в том числе: Наличные')
      expect(labels).toContain('в том числе: Перевод')

      const journal = utils.sheet_to_json<Record<string, unknown>>(book.Sheets['Оплаты'])
      expect(
        journal.map((r) => [r['Дата'], r['Ребёнок'], r['Сумма'], r['Способ оплаты'], r['Заметка']])
      ).toEqual([
        ['03.11.2026', 'Айдана Бекова', 4000, 'Наличные', 'мама'],
        ['20.11.2026', 'Тимур Ахметов', 6000, 'Перевод', ''],
      ])
    })
  })

  describe('the journal of payments', () => {
    const pay = (id: string, over: Record<string, unknown> = {}) =>
      store.set(`organizations/o1/payments/${id}`, {
        invoiceId: 'i-x',
        childId: 'c1',
        amount: 1000,
        method: 'cash',
        date: '2026-11-10',
        branchId: null,
        note: null,
        recordedBy: 'admin1',
        source: 'manual',
        voided: false,
        ...over,
      })
    const lines = (body: string) => body.slice(1).split('\r\n').filter(Boolean)

    beforeEach(() => {
      store.set('organizations/o1/children/c1', { name: 'Айдана Бекова' })
      store.set('organizations/o1/children/c2', { name: 'Тимур Ахметов' })
    })

    it('is a file Excel opens, named for the period', async () => {
      const res = await get(`/orgs/o1/payments/export?${NOV}`)
      expect(res.statusCode).toBe(200)
      expect(res.headers['content-type']).toBe('text/csv; charset=utf-8')
      expect(res.headers['content-disposition']).toBe(
        'attachment; filename="nuroo-payments_2026-11-01_2026-11-30.csv"'
      )
      expect(res.body.charCodeAt(0)).toBe(0xfeff)
    })

    it('lists who paid, when, how much and how, oldest first, with who entered it', async () => {
      pay('p1', { amount: 6000, method: 'bank_transfer', date: '2026-11-20', childId: 'c2' })
      pay('p2', { amount: 4000.5, method: 'cash', date: '2026-11-03', note: 'принесла мама' })

      const rows = lines((await get(`/orgs/o1/payments/export?${NOV}`)).body)

      expect(rows[0]).toBe(
        'Дата;Тип;Ребёнок;Сумма;Валюта;Способ оплаты;Заметка;Кто внёс запись;Филиал'
      )
      expect(rows[1]).toBe(
        '03.11.2026;Оплата;Айдана Бекова;4000,50;KGS;Наличные;принесла мама;Админ Админов;'
      )
      expect(rows[2]).toBe('20.11.2026;Оплата;Тимур Ахметов;6000,00;KGS;Перевод;;Админ Админов;')
    })

    it('names a child deleted from the archive by the name its charges kept', async () => {
      store.set('organizations/o1/invoices/i-gone', {
        childId: 'gone',
        childName: 'Алия Садыкова',
        childDeleted: true,
        amount: 2000,
        status: 'paid',
      })
      pay('p1', { childId: 'gone', invoiceId: 'i-gone', amount: 2000 })

      const rows = lines((await get(`/orgs/o1/payments/export?${NOV}`)).body)
      expect(rows[1]).toContain(';Алия Садыкова;2000,00;')
    })

    it('leaves out payments taken back and those of other periods, and shows a refund as money that went back', async () => {
      pay('p1', { voided: true })
      pay('p2', { date: '2026-10-31' })
      invoice({
        childId: 'c1',
        refunds: [
          {
            id: 'r1',
            amount: 500,
            reason: 'x',
            method: 'cash',
            at: ts('2026-11-15T06:00:00Z'),
            byUid: 'a',
          },
        ],
      })

      const rows = lines((await get(`/orgs/o1/payments/export?${NOV}`)).body)

      expect(rows.some((r) => r.includes('31.10.2026'))).toBe(false)
      const refund = rows.find((r) => r.includes('Возврат'))
      expect(refund).toContain('-500,00')
    })

    it('can be in English, narrowed by branch, and is for admins only', async () => {
      pay('p1', { branchId: 'b1' })
      pay('p2', { branchId: 'b2' })

      const en = lines((await get(`/orgs/o1/payments/export?${NOV}&lang=en&branchId=b1`)).body)
      expect(en[0].startsWith('Date;Type;Child;Amount')).toBe(true)
      expect(en).toHaveLength(2)

      expect((await get('/orgs/o1/payments/export?from=x&to=y')).json().code).toBe('INVALID_PERIOD')
      member = { uid: 's1', role: 'specialist' }
      expect((await get(`/orgs/o1/payments/export?${NOV}`)).statusCode).toBe(403)
    })
  })
})
