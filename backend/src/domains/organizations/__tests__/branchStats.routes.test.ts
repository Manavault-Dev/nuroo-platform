/**
 * The branches page numbers end to end: real route and real money rules over an in-memory
 * Firestore. Revenue comes from every kind of payment, expenses are taken off, and a
 * branch admin sees only their own branch.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest'
import Fastify from 'fastify'
import { resetStore, store } from '../../expenses/__tests__/fakeFirestore.js'

type Member = { uid: string; role: 'org_admin' | 'specialist'; branchId?: string | null }
let member: Member = { uid: 'admin1', role: 'org_admin', branchId: null }

vi.mock('../../../infrastructure/auth/rbac.js', () => ({
  requireOrgMember: async () => member,
  memberBranchScope: (m: Member) => m.branchId ?? null,
}))
vi.mock('../../payments/planLimits.js', () => ({
  checkOrgHasFeature: async () => ({ ok: true }),
}))
vi.mock('../../../infrastructure/database/firebase.js', async () => {
  const { fakeFirestore } = await import('../../expenses/__tests__/fakeFirestore.js')
  return { getFirestore: () => fakeFirestore }
})

const ts = (iso: string) => ({ toDate: () => new Date(iso) })
const month = new Date().toISOString().slice(0, 7)

async function get() {
  const app = Fastify({ logger: false })
  const { branchesRoute } = await import('../branches.routes.js')
  await app.register(branchesRoute)
  await app.ready()
  const res = await app.inject({ method: 'GET', url: '/orgs/o1/branches/stats' })
  await app.close()
  return res
}

beforeEach(() => {
  resetStore()
  member = { uid: 'admin1', role: 'org_admin', branchId: null }
  store.set('organizations/o1/branches/b1', {
    name: 'Центр',
    createdAt: ts('2026-01-01T00:00:00Z'),
  })
  store.set('organizations/o1/branches/b2', {
    name: 'Север',
    createdAt: ts('2026-01-02T00:00:00Z'),
  })
  store.set('organizations/o1/members/m1', { branchId: 'b1', role: 'specialist' })
  store.set('organizations/o1/payments/p1', {
    invoiceId: 'a',
    childId: 'c1',
    amount: 4000,
    method: 'cash',
    date: `${month}-02`,
    branchId: 'b1',
    recordedBy: 'admin',
    source: 'manual',
    voided: false,
  })
  store.set('organizations/o1/payments/p2', {
    invoiceId: 'b',
    childId: 'c2',
    amount: 900,
    method: 'bank_transfer',
    date: `${month}-03`,
    branchId: 'b2',
    recordedBy: 'admin',
    source: 'manual',
    voided: false,
  })
  store.set('organizations/o1/payments/p3', {
    invoiceId: 'c',
    childId: 'c3',
    amount: 300,
    method: 'cash',
    date: `${month}-03`,
    branchId: null,
    recordedBy: 'admin',
    source: 'manual',
    voided: false,
  })
  store.set('organizations/o1/expenses/x1', {
    amount: 1500,
    currency: 'KGS',
    date: `${month}-04`,
    categoryId: 'rent',
    branchId: 'b1',
    paymentMethod: 'cash',
    createdBy: 'a',
    createdAt: new Date(),
    updatedAt: new Date(),
  })
  store.set('organizations/o1/expenseCategories/rent', {
    name: 'Аренда',
    color: '#000000',
    kind: 'operating',
    archived: false,
    system: true,
    sortOrder: 0,
  })
  store.set('organizations/o1/invoices/open', {
    orgId: 'o1',
    childId: 'c1',
    amount: 10000,
    paidAmount: 4000,
    status: 'pending',
    branchId: 'b1',
    dueDate: `${month}-25`,
    sourceType: 'monthly_tuition',
    refunds: [],
    createdAt: ts('2026-11-01T06:00:00Z'),
    updatedAt: ts('2026-11-01T06:00:00Z'),
  })
})

describe('GET /orgs/:orgId/branches/stats', () => {
  it('shows each branch its own revenue, spending, profit and what is owed', async () => {
    const res = await get()
    expect(res.statusCode).toBe(200)
    const body = res.json()
    const b1 = body.stats.find((s: { branchId: string }) => s.branchId === 'b1')
    expect(b1).toMatchObject({
      revenueThisMonth: 4000,
      expensesThisMonth: 1500,
      operatingProfitThisMonth: 2500,
      unpaidCount: 1,
      unpaidAmount: 6000,
      teamCount: 1,
    })
    expect(body.stats.find((s: { branchId: string }) => s.branchId === 'b2')).toMatchObject({
      revenueThisMonth: 900,
      expensesThisMonth: 0,
    })
  })

  it('totals the whole organization and shows money of no branch apart', async () => {
    const body = (await get()).json()
    expect(body.totals).toMatchObject({
      revenueThisMonth: 5200,
      expensesThisMonth: 1500,
      operatingProfitThisMonth: 3700,
    })
    expect(body.unassigned).toMatchObject({ revenueThisMonth: 300 })
  })

  it('shows a branch admin only their branch, with no other branch money', async () => {
    member = { uid: 'admin2', role: 'org_admin', branchId: 'b2' }
    const body = (await get()).json()
    expect(body.stats).toHaveLength(1)
    expect(body.stats[0].branchId).toBe('b2')
    expect(body.totals.revenueThisMonth).toBe(900)
    expect(body.totals.expensesThisMonth).toBe(0)
    expect(body.unassigned).toBeNull()
  })

  it('refuses anyone who is not an admin', async () => {
    member = { uid: 's1', role: 'specialist', branchId: null }
    expect((await get()).statusCode).toBe(403)
  })
})
