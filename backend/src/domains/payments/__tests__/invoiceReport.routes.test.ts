/**
 * The accountant's export and summary, end to end: real routes and the real report rules
 * over an in-memory Firestore that understands range queries.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import Fastify from 'fastify'
import type { FastifyInstance } from 'fastify'

type Data = Record<string, unknown>
const store = new Map<string, Data>()

// ── who is asking ───────────────────────────────────────────────────────────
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

// ── in-memory Firestore with range queries ──────────────────────────────────
const asTime = (v: unknown) =>
  v instanceof Date
    ? v.getTime()
    : typeof (v as { toDate?: () => Date })?.toDate === 'function'
      ? (v as { toDate: () => Date }).toDate().getTime()
      : v
const compare = (a: unknown, op: string, b: unknown) => {
  const x = asTime(a)
  const y = asTime(b)
  if (x === undefined || x === null) return false
  if (op === '>=') return (x as number | string) >= (y as number | string)
  if (op === '<=') return (x as number | string) <= (y as number | string)
  return x === y
}
function collectionRef(
  path: string,
  filters: Array<[string, string, unknown]> = [],
  max = Infinity
): unknown {
  // Like Firestore's: every where() / limit() gives a NEW query, the original is untouched.
  return {
    where: (f: string, op: string, v: unknown) =>
      collectionRef(path, [...filters, [f, op, v]], max),
    limit: (n: number) => collectionRef(path, filters, n),
    get: async () => {
      const prefix = `${path}/`
      const docs = [...store.entries()]
        .filter(([p]) => p.startsWith(prefix) && !p.slice(prefix.length).includes('/'))
        .filter(([, d]) => filters.every(([f, op, v]) => compare(d[f], op, v)))
        .slice(0, max)
        .map(([p, d]) => ({ id: p.slice(prefix.length), data: () => d }))
      return { docs, size: docs.length, empty: docs.length === 0 }
    },
  }
}
vi.mock('../../../infrastructure/database/firebase.js', () => ({
  getFirestore: () => ({
    doc: (path: string) => ({
      get: async () => ({
        id: path.slice(path.lastIndexOf('/') + 1),
        exists: store.has(path),
        data: () => store.get(path),
      }),
    }),
    collection: collectionRef,
  }),
}))

const ts = (iso: string) => ({ toDate: () => new Date(iso) })
let n = 0
function seed(id: string, over: Data = {}, org = 'o1') {
  store.set(`organizations/${org}/invoices/${id}`, {
    orgId: org,
    parentId: 'p1',
    childId: 'c1',
    amount: 5000,
    currency: 'KGS',
    description: 'Ноябрь',
    dueDate: '2026-11-10',
    status: 'pending',
    createdBy: 'system',
    createdAt: ts('2026-11-01T06:00:00Z'),
    updatedAt: ts('2026-11-01T06:00:00Z'),
    ...over,
  })
}

async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({ logger: false })
  const { invoiceReportRoutes } = await import('../invoiceReport.routes.js')
  await app.register(invoiceReportRoutes)
  await app.ready()
  return app
}

const PERIOD = 'from=2026-11-01&to=2026-11-30'

describe('accountant export and summary', () => {
  let app: FastifyInstance
  beforeEach(async () => {
    store.clear()
    n = 0
    member = { uid: 'admin1', role: 'org_admin', branchId: null }
    store.set('organizations/o1/children/c1', { name: 'Айдана Бекова' })
    store.set('organizations/o1/children/c2', { firstName: 'Тимур', lastName: 'Ахметов' })
    store.set('users/p1', { name: 'Бекова Мээрим' })
    store.set('users/p2', { email: 'p2@example.com' })
    store.set('organizations/o1/branches/b1', { name: 'Центральный' })
    app = await buildApp()
  })
  afterEach(async () => {
    await app.close()
  })

  const get = (url: string) => app.inject({ method: 'GET', url })
  const csv = (res: { body: string }) => res.body.slice(1).split('\r\n').filter(Boolean)

  describe('export', () => {
    it('sends a file Excel can open, named for the period', async () => {
      seed('a')

      const res = await get(`/orgs/o1/invoices/export?${PERIOD}`)

      expect(res.statusCode).toBe(200)
      expect(res.headers['content-type']).toBe('text/csv; charset=utf-8')
      expect(res.headers['content-disposition']).toBe(
        'attachment; filename="nuroo-invoices_2026-11-01_2026-11-30.csv"'
      )
      expect(res.headers['cache-control']).toBe('no-store')
      expect(res.body.charCodeAt(0)).toBe(0xfeff)
    })

    it('names the child, the parent and the branch, not just their ids', async () => {
      seed('a', { branchId: 'b1' })
      seed('b', { childId: 'c2', parentId: 'p2', dueDate: '2026-11-12' })

      const rows = csv(await get(`/orgs/o1/invoices/export?${PERIOD}`)).slice(1)

      expect(rows[0].split(';').slice(4, 6)).toEqual(['Айдана Бекова', 'Бекова Мээрим'])
      expect(rows[0].split(';')[11]).toBe('Центральный')
      expect(rows[1].split(';').slice(4, 6)).toEqual(['Тимур Ахметов', 'p2@example.com'])
    })

    it('names a child deleted from the archive by the name the charge kept', async () => {
      seed('a', { childId: 'gone', childName: 'Алия Садыкова', childDeleted: true })

      const rows = csv(await get(`/orgs/o1/invoices/export?${PERIOD}`)).slice(1)

      expect(rows[0].split(';')[4]).toBe('Алия Садыкова')
    })

    it('lists invoices that fall due in the period, by date, and nothing from other periods', async () => {
      seed('late', { dueDate: '2026-11-25' })
      seed('early', { dueDate: '2026-11-02' })
      seed('october', { dueDate: '2026-10-31' })
      seed('december', { dueDate: '2026-12-01' })

      const rows = csv(await get(`/orgs/o1/invoices/export?${PERIOD}`)).slice(1)

      expect(rows.map((r) => r.split(';')[0])).toEqual(['early', 'late'])
    })

    it('can list by the day money arrived instead', async () => {
      seed('paidInNov', {
        status: 'paid',
        dueDate: '2026-10-20',
        paidAt: ts('2026-11-05T09:00:00Z'),
      })
      seed('dueInNov', { dueDate: '2026-11-15' })
      seed('paidInDec', {
        status: 'paid',
        dueDate: '2026-11-15',
        paidAt: ts('2026-12-03T09:00:00Z'),
      })

      const rows = csv(await get(`/orgs/o1/invoices/export?${PERIOD}&basis=paid`)).slice(1)

      expect(rows.map((r) => r.split(';')[0])).toEqual(['paidInNov'])
    })

    it('narrows by status and by what the invoice is for', async () => {
      seed('a', { status: 'paid', paidAt: ts('2026-11-05T09:00:00Z') })
      seed('b', { sourceType: 'course' })
      seed('c', { sourceType: 'course', status: 'paid', paidAt: ts('2026-11-06T09:00:00Z') })

      const courses = csv(await get(`/orgs/o1/invoices/export?${PERIOD}&sourceType=course`)).slice(
        1
      )
      const paidCourses = csv(
        await get(`/orgs/o1/invoices/export?${PERIOD}&sourceType=course&status=paid`)
      ).slice(1)

      expect(courses.map((r) => r.split(';')[0]).sort()).toEqual(['b', 'c'])
      expect(paidCourses.map((r) => r.split(';')[0])).toEqual(['c'])
    })

    it('does not mix in another organization’s invoices', async () => {
      seed('mine')
      seed('theirs', {}, 'o2')

      const rows = csv(await get(`/orgs/o1/invoices/export?${PERIOD}`)).slice(1)

      expect(rows.map((r) => r.split(';')[0])).toEqual(['mine'])
    })

    it('a branch administrator gets only their own branch, whatever they ask for', async () => {
      member = { uid: 'admin2', role: 'org_admin', branchId: 'b1' }
      seed('here', { branchId: 'b1' })
      seed('elsewhere', { branchId: 'b2' })
      seed('nobranch')

      const rows = csv(await get(`/orgs/o1/invoices/export?${PERIOD}&branchId=b2`)).slice(1)

      expect(rows.map((r) => r.split(';')[0])).toEqual(['here'])
    })

    it('can be asked in English', async () => {
      seed('a')

      const header = csv(await get(`/orgs/o1/invoices/export?${PERIOD}&lang=en`))[0]

      expect(header.split(';')[0]).toBe('Invoice number')
    })

    it('is only for organization admins', async () => {
      member = { uid: 'spec1', role: 'specialist', branchId: null }
      seed('a')

      const res = await get(`/orgs/o1/invoices/export?${PERIOD}`)

      expect(res.statusCode).toBe(403)
      expect(res.body).not.toContain('Ноябрь')
    })

    it('refuses a period it cannot understand, an unknown source or an unknown basis', async () => {
      const bad = await get('/orgs/o1/invoices/export?from=2026-11-31&to=2026-12-01')
      const reversed = await get('/orgs/o1/invoices/export?from=2026-12-01&to=2026-11-01')
      const missing = await get('/orgs/o1/invoices/export')
      const source = await get(`/orgs/o1/invoices/export?${PERIOD}&sourceType=gift`)
      const basis = await get(`/orgs/o1/invoices/export?${PERIOD}&basis=whenever`)

      expect([bad, reversed, missing].map((r) => r.statusCode)).toEqual([400, 400, 400])
      expect(bad.json()).toMatchObject({ code: 'INVALID_PERIOD' })
      expect(source.json()).toMatchObject({ code: 'INVALID_SOURCE_TYPE' })
      expect(basis.json()).toMatchObject({ code: 'INVALID_BASIS' })
    })

    it('asks for a shorter period rather than silently cutting the list', async () => {
      for (let i = 0; i < 5001; i++) seed(`inv${i}`)

      const res = await get(`/orgs/o1/invoices/export?${PERIOD}`)

      expect(res.statusCode).toBe(422)
      expect(res.json()).toMatchObject({ code: 'PERIOD_TOO_LARGE' })
    })
  })

  describe('summary', () => {
    it('gives received, expected and overdue for the period', async () => {
      const today = new Date()
      const day = (offset: number) => {
        const d = new Date(today.getTime() + offset * 86_400_000)
        return d.toISOString().split('T')[0]
      }
      seed('paid', {
        status: 'paid',
        dueDate: day(-5),
        paidAt: { toDate: () => today },
        amount: 4000,
      })
      seed('late', { dueDate: day(-3), amount: 2500 })
      seed('soon', { dueDate: day(3), amount: 1500 })
      seed('canceled', { status: 'canceled', dueDate: day(-2) })

      const res = await get(`/orgs/o1/invoices/summary?from=${day(-10)}&to=${day(10)}`)
      const { summary, truncated } = res.json()

      expect(res.statusCode).toBe(200)
      expect(truncated).toBe(false)
      expect(summary.received).toEqual({ count: 1, amount: 4000 })
      expect(summary.overdue).toEqual({ count: 1, amount: 2500 })
      expect(summary.expected).toEqual({ count: 1, amount: 1500 })
    })

    it('a branch administrator sees only their own branch', async () => {
      member = { uid: 'admin2', role: 'org_admin', branchId: 'b1' }
      seed('mine', { branchId: 'b1', dueDate: '2099-11-10', amount: 100 })
      seed('other', { branchId: 'b2', dueDate: '2099-11-10', amount: 900 })

      const res = await get('/orgs/o1/invoices/summary?from=2099-11-01&to=2099-11-30')

      expect(res.json().summary.expected).toEqual({ count: 1, amount: 100 })
    })

    it('is only for organization admins, and wants a valid period', async () => {
      member = { uid: 'spec1', role: 'specialist', branchId: null }
      expect((await get(`/orgs/o1/invoices/summary?${PERIOD}`)).statusCode).toBe(403)

      member = { uid: 'admin1', role: 'org_admin', branchId: null }
      const bad = await get('/orgs/o1/invoices/summary?from=x&to=y')
      expect(bad.statusCode).toBe(400)
      expect(bad.json()).toMatchObject({ code: 'INVALID_PERIOD' })
    })
  })

  describe('summary with money taken by hand', () => {
    const payment = (id: string, over: Record<string, unknown> = {}) =>
      store.set(`organizations/o1/payments/${id}`, {
        invoiceId: 'i1',
        childId: 'c1',
        amount: 1000,
        method: 'cash',
        date: '2026-11-05',
        branchId: null,
        recordedBy: 'a',
        source: 'manual',
        voided: false,
        ...over,
      })

    it('counts cash and transfers as received, and expects only what is left', async () => {
      seed('a', {
        amount: 10000,
        dueDate: '2026-11-25',
        status: 'pending',
        paidAmount: 4000,
        ledger: true,
      })
      payment('p1', { invoiceId: 'a', amount: 1500, method: 'cash', date: '2026-11-03' })
      payment('p2', { invoiceId: 'a', amount: 2500, method: 'bank_transfer', date: '2026-11-12' })

      const { summary } = (await get(`/orgs/o1/invoices/summary?${PERIOD}`)).json()

      expect(summary.received).toEqual({ count: 1, amount: 4000 })
      // its day (25 Nov) has passed by the time anyone reads this: what is left is overdue
      expect(summary.overdue).toEqual({ count: 1, amount: 6000 })
    })

    it('counts a payment for an invoice that falls due in another month', async () => {
      seed('old', {
        amount: 8000,
        dueDate: '2026-09-10',
        status: 'overdue',
        paidAmount: 2000,
        ledger: true,
        sourceType: 'monthly_tuition',
      })
      payment('p1', { invoiceId: 'old', amount: 2000, date: '2026-11-08' })

      const { summary } = (await get(`/orgs/o1/invoices/summary?${PERIOD}`)).json()

      expect(summary.received).toEqual({ count: 1, amount: 2000 })
      expect(summary.bySource.monthly_tuition.received.amount).toBe(2000)
    })

    it('leaves out a payment taken back, and narrows to a branch', async () => {
      seed('a', { branchId: 'b1', ledger: true })
      payment('p1', { invoiceId: 'a', amount: 700, branchId: 'b1' })
      payment('p2', { invoiceId: 'a', amount: 900, voided: true, branchId: 'b1' })
      seed('b', { branchId: 'b2', ledger: true })
      payment('p3', { invoiceId: 'b', amount: 300, branchId: 'b2' })

      const all = (await get(`/orgs/o1/invoices/summary?${PERIOD}`)).json().summary
      expect(all.received.amount).toBe(1000)

      const one = (await get(`/orgs/o1/invoices/summary?${PERIOD}&branchId=b1`)).json().summary
      expect(one.received.amount).toBe(700)
    })
  })
})
